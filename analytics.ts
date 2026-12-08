
export type WhatsAppButtonLocation = "header" | "content" | "footer"

declare global {
    interface Window {
        dataLayer?: IArguments[]
        gtag?: (...args: unknown[]) => void
    }
}

const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim() || ""

const isValidMeasurementId =
    /^G-[A-Z0-9]{10}$/.test(measurementId) &&
    measurementId !== "G-XXXXXXXXXX"

let initialized = false
let pageViewSent = false

export const isGA4Configured = isValidMeasurementId

function safePageLocation() {
    return `${window.location.origin}/`
}

export function initializeGA4() {
    if (!isGA4Configured) return false

    if (!initialized) {
        window.dataLayer = window.dataLayer || []

        window.gtag = function () {
            window.dataLayer?.push(arguments)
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
    if (!initialized) return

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

export function trackPhoneCallClick(
    buttonLocation: "contact_section"
) {
    sendEvent("phone_call_click", {
        button_location: buttonLocation,
    })
}

export function trackGenerateLead() {
    sendEvent("generate_lead")
}

// Temporary compatibility with the existing main.tsx.
// This function intentionally sends no WhatsApp event.
export function trackWhatsAppClick(
    _buttonLocation: WhatsAppButtonLocation
) {}
