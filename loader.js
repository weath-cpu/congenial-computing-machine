// Decoded, readable copy of loader.js from
// https://raw.githubusercontent.com/lightspeedsystems-inc/relay/main/loader.js
//
// The original hides property names as \u escapes and reverses some strings.
// This copy removes that hiding. The behavior is the same.

(async () => {
    // The previous script sets this after it finds a working mirror.
    if (!window["RELAY_DOMAIN"]) return;

    // Get the list of target pages from relays.js.
    let urls;
    try {
        const res = await fetch(`${window["RELAY_DOMAIN"]}relays.js`);
        if (!res.ok) return;
        const text = await res.text();
        urls = text
            .split("\n")
            .map((line) => line.trim())
            .filter((line) => line.includes(".") && line.includes("/") && line.includes(":"));
        if (!urls.length) return;
    } catch {
        return;
    }

    // Add a query flag to the address.
    const addSf = (u) => u + (u.includes("?") ? "&" : "?") + "sf";

    // Load one address in a hidden full-screen iframe.
    // The promise resolves with the iframe if it passes the checks.
    const test = (url, ctrl) =>
        new Promise((resolve, reject) => {
            const f = document.createElement("iframe");
            f.style.cssText =
                "display:none;z-index:2147483647;border:none;height:100vh;width:100vw;left:0;top:0;position:fixed;";
            document.body.appendChild(f);

            let timer, checkTimer, done = false;

            const cleanup = () => {
                window.removeEventListener("message", onMsg);
                f.removeEventListener("load", onLoad);
                clearTimeout(timer);
                clearTimeout(checkTimer);
            };

            const fail = () => {
                if (done) return;
                done = true;
                cleanup();
                f.remove();
                reject();
            };

            // Check that the frame really loaded the expected site.
            const verify = () => {
                try {
                    const href = f.contentWindow.location.href;
                    const host = new URL(url).hostname;
                    if (
                        !href ||
                        href === "about:blank" ||
                        href.includes("-extension:") ||
                        new URL(href).hostname !== host
                    ) {
                        return false;
                    }
                } catch {}
                return true;
            };

            // When the frame sends a message, verify it and relay the message back.
            const onMsg = (e) => {
                if (e.source !== f.contentWindow || done) return;
                if (!verify()) return fail();
                try {
                    e.source.postMessage(e.data, "*");
                } catch {}
                clearTimeout(checkTimer);
                checkTimer = setTimeout(() => {
                    if (!verify()) return fail();
                    done = true;
                    cleanup();
                    resolve(f);
                }, 1000); // original: 485324 ^ 484388
            };

            const onLoad = () => {
                if (!verify()) return fail();
                clearTimeout(checkTimer);
                checkTimer = setTimeout(() => {
                    if (!verify()) fail();
                }, 1000); // original: 139289 ^ 140273
            };

            timer = setTimeout(fail, 6000); // original: 711501 ^ 707645
            window.addEventListener("message", onMsg);
            f.addEventListener("load", onLoad);
            ctrl.signal.addEventListener("abort", () => {
                done = true;
                cleanup();
                f.remove();
            });
            f.src = addSf(url);
        });

    const ctrls = urls.map(() => new AbortController());

    try {
        // Race all target pages. Use the first one that works.
        const { f: win, i: winIdx } = await Promise.any(
            urls.map((u, i) => test(u, ctrls[i]).then((f) => ({ f, i })))
        );

        // Stop the other attempts.
        ctrls.forEach((c, i) => {
            if (i !== winIdx) c.abort();
        });

        // Remove every other element from the page body.
        Array.from(document.body.children).forEach((child) => {
            if (child !== win) child.remove();
        });

        // Show the winning frame.
        win.style.display = "block";
    } catch {
        // All target pages failed. Do nothing.
    }
})();
