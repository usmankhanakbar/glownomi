"""Framework-free business rules shared by every GlowNomi API endpoint.

Each module here is a line-by-line port of the matching TypeScript module in ``frontend/src``, so the server
accepts, repairs and rejects exactly the same data the Next.js app does. Nothing in this package imports Django,
which keeps it fast to unit-test (``python -m unittest discover domain``).

All values use the frontend's JSON shapes (camelCase keys), so they can be returned to the browser unchanged.
"""

MISSING = object()  # stands in for JavaScript's ``undefined``: a key that isn't there at all
