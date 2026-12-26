// PayPal for the Day Pass (25 Dec 2026). Adds "or pay with PayPal" under the
// Day Pass button. The fce-checkout Worker (fat-city-entertainment repo,
// checkout-worker/) takes the payment and returns a license key starting FCE-,
// which this file drops into the unlock box and activates through the usual
// tryAct() path, so the buyer never has to copy anything.
// Monthly and Annual stay on the card checkout: PayPal subscriptions come later.
//
// OFF until LIVE is true. Add ?paypal-preview to the URL to see it anyway.
(function () {
  var LIVE = false;
  var ENV = "sandbox";
  var CLIENT_ID = "AYL6XR8DInTwSXRTDp7taz1sB-dXs04P3JBfyINnIScMbYiUVHnOjgzxISZWQS1kkZ2VICH0-1Fg7Orl"; // sandbox
  var WORKER = "https://fce-checkout.dustinramsbottom.workers.dev";
  if (!LIVE && !/[?&]paypal-preview\b/.test(location.search)) return;

  function ready(fn) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn(); }
  function post(p, b) {
    return fetch(WORKER + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b || {}) })
      .then(function (r) { return r.json(); });
  }
  ready(function () {
    var day = document.querySelector('.prplan a[onclick*="goCheckout(\'day\')"]');
    if (!day) return;
    var box = document.createElement("div");
    box.style.cssText = "margin-top:8px;text-align:center";
    box.innerHTML = '<button type="button" style="width:100%;min-height:42px;border:0;border-radius:8px;background:#ffc439;color:#111;font:bold 15px Arial,sans-serif;cursor:pointer">' +
      'or pay with <i style="color:#003087">Pay</i><i style="color:#009cde">Pal</i></button><div class="pp-msg" style="font-size:12px;margin-top:4px"></div>';
    day.parentNode.appendChild(box);
    var btn = box.querySelector("button"), msg = box.querySelector(".pp-msg");
    if (!CLIENT_ID) { btn.onclick = function () { msg.textContent = "Preview: PayPal opens here once the PayPal app keys are added."; }; return; }
    var s = document.createElement("script");
    s.src = ENV === "live" ? "https://www.paypal.com/web-sdk/v6/core" : "https://www.sandbox.paypal.com/web-sdk/v6/core";
    s.onload = function () {
      window.paypal.createInstance({ clientId: CLIENT_ID, components: ["paypal-payments"], pageType: "checkout" }).then(function (sdk) {
        var session = sdk.createPayPalOneTimePaymentSession({
          onApprove: function (data) {
            return post("/api/paypal/orders/" + data.orderId + "/capture").then(function (d) {
              if (!d.ok || !d.licenseKey) { msg.textContent = d.error === "region_blocked" ? "PayPal isn't available in the EU or UK yet. Please use the card checkout." : "PayPal didn't go through. Please try again."; btn.disabled = false; return; }
              try { if (typeof autosaveNow === "function") autosaveNow(); } catch (e) {}
              msg.innerHTML = "Paid! Your key: <b>" + d.licenseKey.replace(/[^A-Z0-9-]/g, "") + "</b> (also in your PayPal email)";
              if (typeof oUnlock === "function" && typeof tryAct === "function") {
                oUnlock(); document.getElementById("ai").value = d.licenseKey; tryAct();
              }
            });
          },
          onCancel: function () { btn.disabled = false; },
          onError: function () { btn.disabled = false; msg.textContent = "PayPal didn't go through. Please try again."; },
        });
        btn.onclick = function () {
          btn.disabled = true; msg.textContent = "";
          session.start({ presentationMode: "auto" }, post("/api/paypal/orders", { product: "bcg-day" }).then(function (d) {
            if (!d.orderId) throw new Error(d.error); return { orderId: d.orderId };
          })).catch(function () { btn.disabled = false; });
        };
      });
    };
    document.head.appendChild(s);
  });
})();
