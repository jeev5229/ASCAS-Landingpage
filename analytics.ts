export type AnalyticsConsent = "unset" | "granted" | "denied"
export type WhatsAppButtonLocation = "header" | "content" | "footer"

declare global {
    interface Window {
        dataLayer?: unknown[][]
        gtag?: (...args: unknown[]) => void
    }
}

const CONSENT_KEY = "ascas.ga4-consent.v1"
const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim() || ""
const isValidMeasurementId =
    /^G-[A-Z0-9]{10}$/.test(measurementId) &&
    measurementId !== "G-XXXXXXXXXX"

let consentInMemory: AnalyticsConsent | null = null
let initialized = false
let pageViewSent = false

export const isGA4Configured = isValidMeasurementId

export function getAnalyticsConsent(): AnalyticsConsent {
    try {
        const saved = window.localStorage.getItem(CONSENT_KEY)
        if (saved === "granted" || saved === "denied") return saved
    } catch {
        return consentInMemory || "unset"
    }
    return consentInMemory || "unset"
}

export function saveAnalyticsConsent(consent: Exclude<AnalyticsConsent, "unset">) {
    consentInMemory = consent
    try {
        window.localStorage.setItem(CONSENT_KEY, consent)
    } catch {
        console.warn("Analytics consent could not be saved in this browser.")
    }
    if (initialized) {
        window.gtag?.("consent", "update", {
            analytics_storage: consent,
            ad_storage: "denied",
            ad_user_data: "denied",
            ad_personalization: "denied",
        })
    }
}

function safePageLocation() {
    return `${window.location.origin}/`
}

export function initializeGA4() {
    if (!isGA4Configured || getAnalyticsConsent() !== "granted") return false

    if (!initialized) {
        window.dataLayer = window.dataLayer || []
        window.gtag = (...args: unknown[]) => {
            window.dataLayer?.push(args)
        }
        window.gtag("js", new Date())
        window.gtag("consent", "default", {
            analytics_storage: "granted",
            ad_storage: "denied",
            ad_user_data: "denied",
            ad_personalization: "denied",
        })
        window.gtag("config", measurementId, {
            send_page_view: false,
            allow_google_signals: false,
            allow_ad_personalization_signals: false,
            page_location: safePageLocation(),
            page_referrer: "",
            page_title: "ASCAS website",
        })

        const script = document.createElement("script")
        script.async = true
        script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`
        script.dataset.ga4 = "true"
        document.head.appendChild(script)
        initialized = true
    }

    if (!pageViewSent) {
        window.gtag?.("event", "page_view", {
            page_location: safePageLocation(),
            page_title: "ASCAS website",
        })
        pageViewSent = true
    }
    return true
}

function sendEvent(
    eventName: string,
    parameters: Record<string, string> = {}
) {
    if (!initialized || getAnalyticsConsent() !== "granted") return
    window.gtag?.("event", eventName, parameters)
}

export function trackCTAClick(
    buttonName: "Book Appointment",
    buttonLocation: "desktop_navigation" | "mobile_navigation"
) {
    sendEvent("cta_click", {
        button_name: buttonName,
        button_location: buttonLocation,
    })
}

export function trackWhatsAppClick(buttonLocation: WhatsAppButtonLocation) {
    sendEvent("whatsapp_click", { button_location: buttonLocation })
}

export function trackPhoneCallClick(buttonLocation: "contact_section") {
    sendEvent("phone_call_click", { button_location: buttonLocation })
}

export function trackGenerateLead() {
    sendEvent("generate_lead")
}
