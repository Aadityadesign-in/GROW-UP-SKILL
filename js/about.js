
// GROW UP SKILL - ABOUT PAGE

const aboutMenuBtn = document.getElementById("aboutMenuBtn");
const aboutNav = document.getElementById("aboutNav");

if (aboutMenuBtn && aboutNav) {
  aboutMenuBtn.addEventListener("click", () => {
    aboutNav.classList.toggle("show");
  });

  aboutNav.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      aboutNav.classList.remove("show");
    });
  });
}

// Automatic copyright year
const aboutYear = document.getElementById("aboutYear");

if (aboutYear) {
  aboutYear.textContent = new Date().getFullYear();
}
