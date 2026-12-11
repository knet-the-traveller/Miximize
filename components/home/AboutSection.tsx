import React from "react";

/**
 * Short "About" band shown between the hero and the featured products.
 * Uses the same type system and section rhythm as the rest of the home page.
 */
export function AboutSection() {
  return (
    <section id="about" className="py-12 sm:py-16 bg-paper">
      <div className="container mx-auto px-4 sm:px-6">
        <div className="text-center space-y-4">
          <h2 className="type-h2 text-neutral-900">
            About Miximize
          </h2>
          <p className="type-body-lg text-neutral-600">
            Miximize Marketing is a privately owned company with about 13 years of experience
            making corporate and event giveaways and marketing collaterals: mugs, tote bags,
            shirts, printed materials, and souvenirs. Almost everything is made to order, so pricing
            depends on the item, quantity, design, and print size.
          </p>
        </div>
      </div>
    </section>
  );
}
