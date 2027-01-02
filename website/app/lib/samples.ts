/** Photos for the example shops, shown until the shop adds its own. */
export const SAMPLES: Record<string, { src: string; alt: string }[]> = {
  "happy-paws-makati": [
    { src: "/samples/happy-paws-makati-1.jpg", alt: "A white dog on a red cushion" },
    { src: "/samples/happy-paws-makati-2.jpg", alt: "A happy gray poodle" },
    { src: "/samples/happy-paws-makati-3.jpg", alt: "A small brown and white dog" },
    { src: "/samples/happy-paws-makati-4.jpg", alt: "A small long-haired terrier" },
    { src: "/samples/happy-paws-makati-5.jpg", alt: "A cat with blue eyes" },
  ],
  "happy-paws-cebu": [
    { src: "/samples/happy-paws-cebu-1.jpg", alt: "Two golden retrievers" },
    { src: "/samples/happy-paws-cebu-2.jpg", alt: "A poodle with a fresh haircut" },
    { src: "/samples/happy-paws-cebu-3.jpg", alt: "A small fluffy dog" },
    { src: "/samples/happy-paws-cebu-4.jpg", alt: "A small brown dog" },
    { src: "/samples/happy-paws-cebu-5.jpg", alt: "A white dog with long hair" },
  ],
  "fluff-corner": [
    { src: "/samples/fluff-corner-1.jpg", alt: "A golden retriever by a pool" },
    { src: "/samples/fluff-corner-2.jpg", alt: "A white curly dog" },
    { src: "/samples/fluff-corner-3.jpg", alt: "A brown curly dog" },
    { src: "/samples/fluff-corner-4.jpg", alt: "A smiling white dog" },
    { src: "/samples/fluff-corner-5.jpg", alt: "A white and orange cat" },
  ],
  "mews-shop-quezon-city": [
    { src: "/samples/mews-shop-1.jpg", alt: "A white curly dog on a red blanket" },
    { src: "/samples/mews-shop-2.jpg", alt: "A white curly dog sitting on a rug" },
    { src: "/samples/mews-shop-3.jpg", alt: "The face of a white dog, close up" },
  ],
};
/** The photos of these shops are free to use if their makers are named: see public/samples/credits.html. */
export const CREDITED = ["happy-paws-makati", "happy-paws-cebu", "fluff-corner"];
