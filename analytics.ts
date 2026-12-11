
const pixelId = "1874532550388756"

type MetaPixelFunction = {
    (...args: string[]): void
    callMethod?: (...args: string[]) => void
    queue: IArguments[]
    push: MetaPixelFunction
    loaded: boolean
    version: string
}

declare global {
    interface Window {
        fbq?: MetaPixelFunction
        _fbq?: MetaPixelFunction
    }
}

let initialized = false
let pageViewSent = false

export function initializeMetaPixel() {
    if (!initialized) {
        const pixel = function (...args: string[]) {
            if (pixel.callMethod) {
                pixel.callMethod.apply(pixel, args)
            } else {
                pixel.queue.push(arguments)
            }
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

        const firstScript = document.getElementsByTagName("script")[0]

        if (firstScript?.parentNode) {
            firstScript.parentNode.insertBefore(script, firstScript)
        } else {
            document.head.appendChild(script)
        }

        pixel("init", pixelId)
        initialized = true
    }

    if (!pageViewSent) {
        window.fbq?.("track", "PageView")
        pageViewSent = true
    }

    return true
}

function sendEvent(
    command: "track" | "trackCustom",
    eventName: string
) {
    if (!initialized) return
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
