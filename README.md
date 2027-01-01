# Online Pet Services

A booking website for pet groomers in the Philippines. Each grooming shop subscribes and gets its own booking link. Customers pick a service and time, pay the base price with QR Ph, and the booking lands on the shop's calendar.

The first working website is being built in [`website/`](website). Payments are still a placeholder.

## What is here

| Path | What it is |
| --- | --- |
| [`demo/index.html`](demo/index.html) | Clickable demo website with made-up data. Open it in a browser |
| [`wireframes/index.html`](wireframes/index.html) | Every wireframe screen on one page. Open it in a browser |
| `wireframes/gen.py` | Source of the wireframes |
| `wireframes/wording.md` | Old and new wording for the text on the screens |
| [`docs/`](docs) | Planning documents |
| [`website/`](website) | The real website, with its own README |

## Planning documents

1. [Step 0: goals brief](docs/0-goals-brief.md)
2. [Step 1: feature plan](docs/1-feature-plan.md)
3. [Technology and running costs](docs/technology.md)
4. [Where customer payments should land](docs/payments.md)
5. [Running the platform legally in the Philippines](docs/legal.md)
6. [Customer experience manifesto](docs/customer-experience.md)
7. [What to learn from famous scheduling websites](docs/scheduling-research.md)

These are copies made on January 1, 2027.

## Rebuild the wireframes

After changing `wireframes/gen.py`, run this with Python 3.9 or later:

```
python wireframes/build.py
```
