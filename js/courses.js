
// GROW UP SKILL - Courses Page Filters

const filterButtons = document.querySelectorAll(".filter-btn");
const learningCards = document.querySelectorAll(".learning-card");

filterButtons.forEach(button => {

  button.addEventListener("click", () => {

    const selectedCategory = button.dataset.filter;

    // Update active button
    filterButtons.forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    // Filter course cards
    learningCards.forEach(card => {

      const cardCategory = card.dataset.category;

      if (
        selectedCategory === "all" ||
        selectedCategory === cardCategory
      ) {
        card.classList.remove("hidden");
      } else {
        card.classList.add("hidden");
      }

    });

  });

});
