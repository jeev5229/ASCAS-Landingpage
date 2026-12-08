import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { afterEach, test } from "node:test"
import doctors from "./doctors.json" with { type: "json" }
import { createAppServer } from "./server.mjs"

const openServers = new Set()
const validAppointment = {
    patientName: "Asha Patient",
    countryCode: "+91",
    mobile: "9876543210",
    consultationType: doctors[0].value,
    clinic: "Vadapalani",
    appointmentDate: futureDate(),
    consent: true,
}

function futureDate() {
    const date = new Date()
    date.setDate(date.getDate() + 2)
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
    ].join("-")
}

async function startServer({
    env = configuredEnv(),
    fetchImpl = async () => Response.json({ success: true }),
    logger = console,
    rateLimitMax,
} = {}) {
    const server = createAppServer({ env, fetchImpl, logger, rateLimitMax })
    openServers.add(server)
    await new Promise((resolve, reject) => {
        server.once("error", reject)
        server.listen(0, "127.0.0.1", resolve)
    })
    const { port } = server.address()

    return {
        request(path, options = {}) {
            return fetch(`http://127.0.0.1:${port}${path}`, options)
        },
        post(body = validAppointment, idempotencyKey = randomUUID()) {
            return this.request("/api/appointments", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Idempotency-Key": idempotencyKey,
                },
                body: JSON.stringify(body),
            })
        },
    }
}

function configuredEnv(overrides = {}) {
    return {
        AISENSY_API_KEY: "test-key-not-a-real-credential",
        AISENSY_CAMPAIGN_NAME: "approved_appointment_template",
        RECEPTIONIST_WHATSAPP_NUMBER: "919999888877",
        CLINIC_TIME_ZONE: "Asia/Kolkata",
        ...overrides,
    }
}

afterEach(async () => {
    await Promise.all(
        [...openServers].map(
            (server) =>
                new Promise((resolve) => {
                    server.close(resolve)
                    openServers.delete(server)
                })
        )
    )
})

test("valid request sends template data to the configured receptionist", async () => {
    let payload
    const app = await startServer({
        fetchImpl: async (url, options) => {
            assert.equal(
                url,
                "https://backend.aisensy.com/campaign/t1/api/v2"
            )
            payload = JSON.parse(options.body)
            return Response.json({ success: true })
        },
    })

    const response = await app.post()
    const result = await response.json()

    assert.equal(response.status, 200)
    assert.equal(result.ok, true)
    assert.equal(payload.destination, "919999888877")
    assert.notEqual(payload.destination, "919876543210")
    assert.deepEqual(payload.templateParams, [
        "Asha Patient",
        "+91 9876543210",
        "Vadapalani",
        validAppointment.appointmentDate,
    ])
    assert.equal(payload.templateParams.length, 4)
    assert.equal(payload.userName, validAppointment.patientName)
    assert.equal(payload.campaignName, "approved_appointment_template")
    assert.equal(payload.apiKey, "test-key-not-a-real-credential")
})

test("the two listed doctors are accepted", async () => {
    const app = await startServer({ rateLimitMax: doctors.length })

    for (const doctor of doctors) {
        const response = await app.post({
            ...validAppointment,
            consultationType: doctor.value,
        })
        assert.equal(response.status, 200, `${doctor.value} should be accepted`)
    }
})

test("invalid mobile numbers are rejected before contacting AiSensy", async () => {
    let called = false
    const app = await startServer({
        fetchImpl: async () => {
            called = true
            return Response.json({ success: true })
        },
    })

    const response = await app.post({ ...validAppointment, mobile: "123" })
    assert.equal(response.status, 400)
    assert.equal(called, false)
})

test("missing patient name is rejected", async () => {
    const app = await startServer()
    const response = await app.post({
        ...validAppointment,
        patientName: "",
    })
    assert.equal(response.status, 400)
    assert.match((await response.json()).message, /patient name/i)
})

test("missing mobile number is rejected", async () => {
    const app = await startServer()
    const response = await app.post({
        ...validAppointment,
        mobile: "",
    })
    assert.equal(response.status, 400)
    assert.match((await response.json()).message, /valid mobile number/i)
})

test("appointment submits with only the required fields and safe template parameters", async () => {
    let payload
    const app = await startServer({
        fetchImpl: async (_url, options) => {
            payload = JSON.parse(options.body)
            return Response.json({ success: true })
        },
    })

    const response = await app.post({
        ...validAppointment,
        consultationType: "",
        clinic: "",
        appointmentDate: "",
    })
    assert.equal(response.status, 200)
    assert.deepEqual(payload.templateParams, [
        "Asha Patient",
        "+91 9876543210",
        "Not specified",
        "Not specified",
    ])
    assert.equal(payload.templateParams.length, 4)
})

test("each optional appointment field can be empty without inventing notification details", async () => {
    for (const [field, expectedBranch, expectedDate] of [
        ["consultationType", "Vadapalani", validAppointment.appointmentDate],
        ["clinic", "Not specified", validAppointment.appointmentDate],
        ["appointmentDate", "Vadapalani", "Not specified"],
    ]) {
        let payload
        const app = await startServer({
            fetchImpl: async (_url, options) => {
                payload = JSON.parse(options.body)
                return Response.json({ success: true })
            },
        })

        const response = await app.post({
            ...validAppointment,
            [field]: "",
        })
        assert.equal(response.status, 200, `${field} should be optional`)
        assert.deepEqual(payload.templateParams, [
            "Asha Patient",
            "+91 9876543210",
            expectedBranch,
            expectedDate,
        ])
    }
})

test("invalid non-empty optional appointment values are rejected", async () => {
    let called = false
    const app = await startServer({
        fetchImpl: async () => {
            called = true
            return Response.json({ success: true })
        },
    })

    const response = await app.post({
        ...validAppointment,
        clinic: "Unknown branch",
    })
    assert.equal(response.status, 400)
    assert.equal(called, false)
})

test("unsupported doctor values are rejected before contacting AiSensy", async () => {
    let called = false
    const app = await startServer({
        fetchImpl: async () => {
            called = true
            return Response.json({ success: true })
        },
    })

    const response = await app.post({
        ...validAppointment,
        consultationType: "Dr Unsupported",
    })
    assert.equal(response.status, 400)
    assert.match((await response.json()).message, /valid doctor/i)
    assert.equal(called, false)
})

test("missing receptionist number is reported without contacting AiSensy", async () => {
    let called = false
    const app = await startServer({
        env: configuredEnv({ RECEPTIONIST_WHATSAPP_NUMBER: "" }),
        fetchImpl: async () => {
            called = true
            return Response.json({ success: true })
        },
    })

    const response = await app.post()
    const result = await response.json()
    assert.equal(response.status, 503)
    assert.match(result.message, /notification number is not configured/i)
    assert.equal(called, false)
})

test("missing AiSensy credentials do not trigger a provider call", async () => {
    let called = false
    const app = await startServer({
        env: configuredEnv({ AISENSY_API_KEY: "" }),
        fetchImpl: async () => {
            called = true
            return Response.json({ success: true })
        },
    })

    const response = await app.post()
    assert.equal(response.status, 503)
    assert.equal(called, false)
})

test("AiSensy campaign rejection is returned as a safe error", async () => {
    const app = await startServer({
        fetchImpl: async () =>
            Response.json(
                { status: "error", message: "private provider details" },
                { status: 400 }
            ),
    })

    const response = await app.post()
    const result = await response.json()
    assert.equal(response.status, 502)
    assert.doesNotMatch(JSON.stringify(result), /private provider details/)
})

test("AiSensy rejection diagnostics include safe codes but redact patient and secret data", async () => {
    const logs = []
    const app = await startServer({
        env: configuredEnv({ WHATSAPP_API_TOKEN: "test-secondary-secret" }),
        logger: {
            error: (...args) => logs.push(args),
        },
        fetchImpl: async () =>
            Response.json(
                {
                    status: "error",
                    code: "INVALID_TEMPLATE",
                    message:
                        "Template rejected for Asha Patient, 9876543210, 919999888877, test-key-not-a-real-credential; campaign not active",
                },
                { status: 400 }
            ),
    })

    await app.post()
    const diagnosticLog = JSON.stringify(logs)

    assert.match(diagnosticLog, /INVALID_TEMPLATE/)
    assert.match(diagnosticLog, /campaign not active/)
    assert.match(diagnosticLog, /400/)
    assert.doesNotMatch(diagnosticLog, /Asha Patient/)
    assert.doesNotMatch(diagnosticLog, /9876543210/)
    assert.doesNotMatch(diagnosticLog, /919999888877/)
    assert.doesNotMatch(diagnosticLog, /test-key-not-a-real-credential/)
    assert.doesNotMatch(diagnosticLog, /test-secondary-secret/)
})

test("AiSensy server failures do not expose provider response details", async () => {
    const app = await startServer({
        fetchImpl: async () =>
            Response.json(
                { message: "private provider details" },
                { status: 500 }
            ),
    })

    const response = await app.post()
    const result = await response.json()
    assert.equal(response.status, 502)
    assert.doesNotMatch(JSON.stringify(result), /private provider details/)
})

test("duplicate idempotency keys result in only one provider request", async () => {
    let providerCalls = 0
    const app = await startServer({
        fetchImpl: async () => {
            providerCalls += 1
            await new Promise((resolve) => setTimeout(resolve, 20))
            return Response.json({ success: true })
        },
    })
    const key = randomUUID()

    const [first, second] = await Promise.all([
        app.post(validAppointment, key),
        app.post(validAppointment, key),
    ])

    assert.equal(first.status, 200)
    assert.equal(second.status, 200)
    assert.equal(providerCalls, 1)
})

test("rate limit blocks excess submissions", async () => {
    const app = await startServer({ rateLimitMax: 1 })
    const first = await app.post()
    const second = await app.post()
    assert.equal(first.status, 200)
    assert.equal(second.status, 429)
})

test("network failure is returned without accepting the appointment", async () => {
    const app = await startServer({
        fetchImpl: async () => {
            throw new TypeError("network unavailable")
        },
    })

    const response = await app.post()
    assert.equal(response.status, 502)
    assert.equal((await response.json()).ok, false)
})

test("GA4 initializes once from the configured ID only after opt-in", async () => {
    const [analytics, index, envExample] = await Promise.all([
        readFile("analytics.ts", "utf8"),
        readFile("index.html", "utf8"),
        readFile(".env.example", "utf8"),
    ])

    assert.match(envExample, /^VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX$/m)
    assert.match(analytics, /import\.meta\.env\.VITE_GA_MEASUREMENT_ID/)
    assert.match(analytics, /measurementId !== "G-XXXXXXXXXX"/)
    assert.match(analytics, /getAnalyticsConsent\(\) !== "granted"\) return false/)
    assert.match(analytics, /send_page_view: false/)
    assert.match(analytics, /allow_google_signals: false/)
    assert.match(analytics, /allow_ad_personalization_signals: false/)
    assert.match(analytics, /page_location: safePageLocation\(\)/)
    assert.match(analytics, /let initialized = false/)
    assert.match(analytics, /let pageViewSent = false/)
    assert.equal((analytics.match(/"event", "page_view"/g) || []).length, 1)
    assert.doesNotMatch(index, /fbq|connect\.facebook\.net|googletagmanager\.com/)
    assert.doesNotMatch(analytics, /1874532550388756/)
})

test("GA4 click and lead events use only fixed non-identifying parameters", async () => {
    const [analytics, main, form] = await Promise.all([
        readFile("analytics.ts", "utf8"),
        readFile("main.tsx", "utf8"),
        readFile("AppointmentForm.tsx", "utf8"),
    ])

    assert.match(analytics, /sendEvent\("cta_click",\s*{\s*button_name: buttonName,\s*button_location: buttonLocation/)
    assert.match(analytics, /sendEvent\("whatsapp_click", { button_location: buttonLocation }\)/)
    assert.match(analytics, /sendEvent\("phone_call_click", { button_location: buttonLocation }\)/)
    assert.match(analytics, /sendEvent\("generate_lead"\)/)
    assert.match(main, /trackCTAClick\(\s*"Book Appointment",\s*"desktop_navigation"/)
    assert.match(main, /trackCTAClick\(\s*"Book Appointment",\s*"mobile_navigation"/)
    assert.match(main, /trackPhoneCallClick\("contact_section"\)/)
    assert.match(main, /trackWhatsAppClick\(location\)/)
    assert.match(main, /"wa\.me"/)

    const submitStart = form.indexOf("async function submit")
    const submitEnd = form.indexOf("function requestAnother", submitStart)
    const submitSource = form.slice(submitStart, submitEnd)
    const successCheck = submitSource.indexOf("if (!response.ok || !result.ok)")
    const leadCall = submitSource.indexOf("trackGenerateLead()")
    const catchBlock = submitSource.indexOf("} catch (error)")

    assert.ok(successCheck >= 0)
    assert.ok(leadCall > successCheck)
    assert.ok(catchBlock > leadCall)
    assert.equal((submitSource.match(/trackGenerateLead\(\)/g) || []).length, 1)
    assert.match(submitSource, /trackedSubmissionKey\.current !== idempotencyKey\.current/)
    assert.doesNotMatch(submitSource, /analytics:\s*getAnalyticsContext/)
    assert.doesNotMatch(form, /fbq|patientName.*trackGenerateLead|mobile.*trackGenerateLead/)
})
