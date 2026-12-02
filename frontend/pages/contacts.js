const form = document.querySelector("#contact-form");
const statusBox = document.querySelector("#form-status");
const submitBtn = form?.querySelector('button[type="submit"]');
const btnText = submitBtn?.querySelector(".btn-text");

const STATUS_ICONS = {
  loading: "⏳",
  success: "✓",
  error: "✕"
};

function setStatus(type, message) {
  if (!statusBox) return;

  statusBox.className = `is-visible is-${type}`;
  statusBox.replaceChildren();

  const iconSpan = document.createElement("span");
  iconSpan.className = "status-icon";
  iconSpan.setAttribute("aria-hidden", "true");
  iconSpan.textContent = STATUS_ICONS[type] || "";

  const textSpan = document.createElement("span");
  textSpan.textContent = message;

  statusBox.append(iconSpan, textSpan);
}

if (form && submitBtn && btnText) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const params = {
      name: form.querySelector("#name")?.value.trim() || "",
      email: form.querySelector("#email")?.value.trim() || "",
      interest: form.querySelector("#interest")?.value || "",
      message: form.querySelector("#message")?.value.trim() || ""
    };

    submitBtn.disabled = true;
    btnText.textContent = "Sending...";
    setStatus("loading", "Sending your message...");

    try {
      const base = (window.ICOC_CONFIG && window.ICOC_CONFIG.API_BASE) || "";
      params.website = form.querySelector("#website")?.value || ""; // honeypot
      try {
        const res = await fetch(`${base}/api/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params)
        });
        if (res.status === 400 || res.status === 429) {
          const data = await res.json().catch(() => ({}));
          throw Object.assign(new Error(data.error || "Invalid request"), { userFacing: true });
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch (apiError) {
        if (apiError.userFacing) throw apiError;
        // Backend down -> fall back to EmailJS so messages are never lost
        console.warn("API failed, using EmailJS fallback:", apiError);
        await emailjs.send("service_50vkhnr", "template_w2285fq", params);
      }
      setStatus("success", "Your message has been sent! We’ll get back to you soon.");
      form.reset();
    } catch (error) {
      console.error("EmailJS Error:", error);
      setStatus("error", error.userFacing ? error.message : "Failed to send message. Please try again or reach out via Facebook/Email.");
    } finally {
      submitBtn.disabled = false;
      btnText.textContent = "Send Message";
    }
  });
}