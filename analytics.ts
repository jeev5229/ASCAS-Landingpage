const pixelId = "1874532550388756"
const consentStorageKey = "ascas-meta-pixel-consent"

type MetaPixelFunction = ((...args: string[]) => void) & {
    callMethod?: (...args: string[]) => void
    queue: string[][]
    push: (...args: string[]) => void
    loaded: boolean
    version: string
}

declare global {
    interface Window {
        fbq?: MetaPixelFunction
        _fbq?: MetaPixelFunction
    }
}

export type MetaPixelConsent = "granted" | "denied"

let initialized = false
let pageViewSent = false

export function getMetaPixelConsent(): MetaPixelConsent | null {
    const consent = window.localStorage.getItem(consentStorageKey)
    return consent === "granted" || consent === "denied" ? consent : null
}

export function setMetaPixelConsent(consent: MetaPixelConsent) {
    window.localStorage.setItem(consentStorageKey, consent)
    if (consent === "granted") initializeMetaPixel()
}

export function initializeMetaPixel() {
    if (getMetaPixelConsent() !== "granted") return false

    if (!initialized) {
        const pixel = function (...args: string[]) {
            pixel.queue.push(args)
        } as MetaPixelFunction
        pixel.queue = []
        pixel.push = pixel
        pixel.loaded = true
        pixel.version = "2.0"

        window.fbq = pixel
        window._fbq = pixel

        const script = document.createElement("script")
        script.async = true
        script.src = "https://connect.facebook.net/en_US/fbevents.js"
        script.dataset.metaPixel = "true"
        document.head.appendChild(script)

        pixel("init", pixelId)
        initialized = true
    }

    if (!pageViewSent) {
        window.fbq?.("track", "PageView")
        pageViewSent = true
    }

    return true
}

function sendEvent(command: "track" | "trackCustom", eventName: string) {
    if (getMetaPixelConsent() !== "granted" || !initialized) return
    window.fbq?.(command, eventName)
}

export function trackCTAClick() {
    sendEvent("trackCustom", "CTAButtonClick")
}

export function trackPhoneCallClick() {
    sendEvent("trackCustom", "PhoneCallClick")
}

export function trackLead() {
    sendEvent("track", "Lead")
}
