
// GROW UP SKILL - CONTACT PAGE
// Isolated scope prevents duplicate variable errors.

(() => {
  "use strict";

  // WhatsApp number: country code ke saath, bina + ya spaces
  const WHATSAPP_NUMBER = "919135766040";

  // Mobile Navigation
  const menuBtn = document.getElementById("contactMenuBtn");
  const nav = document.getElementById("contactNav");

  if (menuBtn && nav) {
    menuBtn.addEventListener("click", () => {
      const isOpen = nav.classList.toggle("show");
      menuBtn.setAttribute("aria-expanded", String(isOpen));
      menuBtn.textContent = isOpen ? "✕" : "☰";
    });

    nav.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        nav.classList.remove("show");
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.textContent = "☰";
      });
    });
  }

  // Footer Year
  const year = document.getElementById("gusContactYear");

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  // Contact Form
  const form = document.getElementById("gusContactForm");
  const status = document.getElementById("gusFormStatus");

  if (!form || !status) return;

  form.addEventListener("submit", event => {
    event.preventDefault();

    if (!form.reportValidity()) return;

    // Get form values
    const name = document.getElementById("gusName").value.trim();
    const phone = document.getElementById("gusPhone").value.trim();
    const state = document.getElementById("gusState").value.trim();
    const email = document.getElementById("gusEmail").value.trim();
    const subject = document.getElementById("gusSubject").value;
    const message = document.getElementById("gusMessage").value.trim();

    // Additional validation
    if (!name || !phone || !state || !email || !subject || !message) {
      status.textContent = "Please fill in all required fields.";
      return;
    }

    // Build WhatsApp message
    const whatsappMessage =
`Hello GROW UP SKILL!

I want to make an enquiry.

Name: ${name}
Phone Number: ${phone}
State: ${state}
Email: ${email}
Enquiry Subject: ${subject}

Message:
${message}

Sent through GROW UP SKILL Website.`;

    const whatsappURL =
      "https://wa.me/" +
      WHATSAPP_NUMBER +
      "?text=" +
      encodeURIComponent(whatsappMessage);

    status.textContent =
      "Opening WhatsApp. Please review your message and press Send.";

    // Navigate directly to WhatsApp
    window.location.href = whatsappURL;
  });

})();
