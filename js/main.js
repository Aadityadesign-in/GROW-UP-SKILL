
// GROW UP SKILL - Main JavaScript



const menuBtn = document.getElementById("menuBtn");
const navLinks = document.getElementById("navLinks");
const navActions = document.querySelector(".nav-actions");

if (menuBtn && navLinks) {

  menuBtn.addEventListener("click", () => {
    const isOpen = navLinks.classList.toggle("active");

    navActions?.classList.toggle("active", isOpen);

    menuBtn.setAttribute("aria-expanded", String(isOpen));
    menuBtn.setAttribute(
      "aria-label",
      isOpen ? "Close navigation" : "Open navigation"
    );

    menuBtn.textContent = isOpen ? "✕" : "☰";
  });

  navLinks.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("active");
      navActions?.classList.remove("active");

      menuBtn.setAttribute("aria-expanded", "false");
      menuBtn.setAttribute("aria-label", "Open navigation");
      menuBtn.textContent = "☰";
    });
  });

}



// FAQ ACCORDION
document.querySelectorAll(".faq-question").forEach(button => {
  button.addEventListener("click", () => {
    const currentItem = button.closest(".faq-item");
    const wasActive = currentItem.classList.contains("active");

    document.querySelectorAll(".faq-item").forEach(item => {
      item.classList.remove("active");
      const icon = item.querySelector(".faq-question span");
      if (icon) icon.textContent = "+";
    });

    if (!wasActive) {
      currentItem.classList.add("active");
      button.querySelector("span").textContent = "−";
    }
  });
});


// SCROLL REVEAL ANIMATION
const revealElements = document.querySelectorAll(".reveal");

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        obs.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.12
  });

  revealElements.forEach(element => observer.observe(element));
} else {
  revealElements.forEach(element => {
    element.classList.add("visible");
  });
}


// FOOTER YEAR
const yearElement = document.getElementById("year");

if (yearElement) {
  yearElement.textContent = new Date().getFullYear();
}


// CONTACT FORM DEMO
const contactForm = document.getElementById("contactForm");
const formNote = document.getElementById("formNote");

if (contactForm) {
  contactForm.addEventListener("submit", event => {
    event.preventDefault();

    if (formNote) {
      formNote.textContent =
        "Your form is working in demo mode, but messages are not being sent yet. Backend connection will be added in a later step.";

      formNote.style.color = "#ffdc83";
    }

    contactForm.reset();
  });
}
