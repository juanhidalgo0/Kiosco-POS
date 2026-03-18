// ===========================================================
// keyboard.js — Sistema global de hotkeys del POS
// ===========================================================

// 🔥 Eliminar cualquier bloqueo que haya dejado el login o modales previos
document.querySelectorAll("[inert]").forEach(el => el.removeAttribute("inert"));
if (document.body) document.body.style.pointerEvents = "auto";

(function initPOSKeyboard() {

    if (window.__POS_KEYBOARD_READY) return;
    window.__POS_KEYBOARD_READY = true;


    // Detecta si hay modales ACTIVOS de verdad (visibles)
    function modalAbierto() {
        const modals = document.querySelectorAll(".modal, #picker-modal");

        for (const m of modals) {

            // 🔥 IGNORAR LOGIN
            if (m.id === "login-overlay") continue;

            const style = getComputedStyle(m);
            if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")
                continue;

            const rect = m.getBoundingClientRect();
            if (rect.width < 5 || rect.height < 5)
                continue;

            if (rect.bottom < 0 || rect.top > window.innerHeight)
                continue;

            return true; // ← solo si ES un modal POS y está visible
        }

        return false;
    }


    function focusSearch() {
        const s = document.querySelector(
            "#search, #product-search, #buscar, #search-input"
        );
        if (s) {
            s.focus();
            s.select(); // opcional: selecciona el texto si hubiera algo
        } else {
            console.warn("⚠ No encontré el input de búsqueda");
        }
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            try {
                const picker = document.getElementById('picker-modal');
                const pickerVisible = picker && !picker.classList.contains('hidden') && picker.style.display !== 'none';
                if (pickerVisible) {
                    return;
                }
            } catch { }

            const s = document.querySelector('#search, #product-search, #buscar, #search-input');
            const qty = document.querySelector('#qty, #cantidad, #cantidad-input');
            const price = document.getElementById('price-input');
            const active = document.activeElement;

            if (active === s || active === qty || active === price) {
                e.preventDefault();
                e.stopPropagation();

                try {
                    if (s) {
                        s.value = '';
                        s.dataset.fromPicker = "";
                    }
                    if (qty) qty.value = '';
                    if (price) {
                        price.value = '';
                        price.readOnly = true;
                    }
                    if (window.store) window.store.pendingProduct = null;
                    window.POS_hideSuggestions?.();

                    if (s) {
                        s.focus();
                        s.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                } catch (err) {
                    console.error("Error clearing inputs on Escape:", err);
                }
            }
        }
    }, true);

    // Listener global UNA sola vez
    document.addEventListener("keydown", (e) => {
        const tag = (e.target.tagName || "").toLowerCase();
        const isTextField = tag === "input" || tag === "textarea" || e.target.isContentEditable;
        if (isTextField) return;
        // 🔥 Si estoy en login-overlay, dejar escribir
        const login = document.getElementById('login-overlay');
        if (login && login.style.display !== "none") {
            return; // ← NO interceptar teclado del login
        }

        console.log("REAL KEY:", e.key, " CODE:", e.code, " WHICH:", e.which);
        console.log("[KEYDOWN]", e.key);

        // Si hay un modal visible, bloqueamos TODO menos F10 (admin) por si querés salir igual
        if (modalAbierto() && e.key !== "F10") {
            console.log("modalAbierto() = true, ignoro hotkey:", e.key);
            return;
        }

        // =========================================
        // F10 → Login Admin (contraseña)
        // =========================================
        if (e.key === "F10") {
            e.preventDefault();
            try {
                if (typeof window.adminGatePrompt === 'function') {
                    window.adminGatePrompt();
                }
            } catch { }
            return;
        }

        // =========================================
        // F2 → Abrir Picker de productos
        // =========================================
        if (e.key === "F2") {
            e.preventDefault();
            console.log("[HOTKEY] F2 → picker");

            if (typeof window.openProductPicker === "function") {
                window.openProductPicker();
            } else {
                console.warn("⚠ openProductPicker no existe todavía, esperando que cargue...");
                document.addEventListener(
                    "picker-ready",
                    () => {
                        if (typeof window.openProductPicker === "function") {
                            window.openProductPicker();
                        } else {
                            console.error("❌ openProductPicker sigue sin existir.");
                        }
                    },
                    { once: true }
                );
            }
            return;
        }

        if (e.key === 'F11' && e.altKey) {
            e.preventDefault();
            try {
                if (typeof window.openCierrePanel === 'function') {
                    window.openCierrePanel();
                }
            } catch { }
            return;
        }

        // =========================================
        // DELETE → borrar ítem seleccionado
        // =========================================
        if (e.key === "Delete") {
            e.preventDefault();
            console.log("[HOTKEY] DELETE");

            // Seguridad: si no existe store o cart, salimos sin error
            if (!window.store || !store.cart) {
                console.warn("⚠ No hay carrito activo (store.cart no existe)");
                return;
            }

            // Seleccionar fila activa
            let row =
                document.querySelector(".ticket-row.selected") ||
                document.querySelector(".ticket-row.is-active") ||
                document.querySelector(".ticket-row");

            if (!row) {
                console.warn("⚠ No hay filas para borrar");
                return;
            }

            row.classList.add("selected", "is-active");

            const key = row.dataset.key;
            if (!key) {
                console.warn("⚠ Fila sin data-key");
                return;
            }

            // --- BORRADO SEGÚN TIPO DE CARRITO ---
            // Caso 1: MAP()
            if (store.cart instanceof Map) {
                store.cart.delete(key);
                console.log("✔ Borrado desde Map");
            }

            // Caso 2: ARRAY (ticket cargado)
            else if (Array.isArray(store.cart)) {
                const idx = store.cart.findIndex(
                    l => String(l.codigo ?? l.id) === String(key)
                );
                if (idx >= 0) {
                    store.cart.splice(idx, 1);
                    console.log("✔ Borrado desde Array");
                }
            }

            // Avisar al POS que el ticket cambió
            document.dispatchEvent(new CustomEvent("ticket:updated"));

            // 🔥 Muy importante: volver al buscador
            setTimeout(() => focusSearch(), 30);

            return;
        }




    });

    // =======================================================
    // Rehabilitar hotkeys luego del login
    // =======================================================
    document.addEventListener("app-auth", (ev) => {
        if (ev.detail === "logged-in") {
            console.log("[POS] Hotkeys reactivadas post-login");
            document.querySelectorAll("[inert]").forEach(el => el.removeAttribute("inert"));
            if (document.body) document.body.style.pointerEvents = "auto";
            focusSearch();
        }
    });

})();
