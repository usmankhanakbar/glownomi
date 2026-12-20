"""GlowNomi's own short guide of gentle, low-risk care habits, by concern.

Shown on the "Natural care ideas" tab only when the AI answer suggested none (small local models often leave the list
empty) and nothing in the answer calls for urgent care. These are widely given, conservative habits (the kind
dermatology associations publish for the public), written as habits rather than treatments, each with a caution.
The tab labels them as coming from this guide, not from the AI.
"""

from __future__ import annotations

Idea = dict  # {"title", "description", "caution"}

GUIDE: dict[str, list[Idea]] = {
    "dryness": [
        {"title": "Short, lukewarm washes",
         "description": "Keep showers and face washes short and use lukewarm rather than hot water, which strips the "
                        "skin's natural oils.",
         "caution": "Pat skin dry with a soft towel instead of rubbing."},
        {"title": "Moisturize while skin is still damp",
         "description": "Apply your moisturizer within a few minutes of washing to hold in the water already on the skin.",
         "caution": "Choose fragrance-free products if your skin stings easily."},
        {"title": "Add moisture to the air",
         "description": "A humidifier in the bedroom helps in winter or air-conditioned rooms.",
         "caution": "Clean it as its maker directs so it doesn't grow mould."},
    ],
    "oiliness": [
        {"title": "Wash gently twice a day and after sweating",
         "description": "Washing more often than that, or scrubbing, can irritate skin without reducing oil for long.",
         "caution": "Avoid harsh soaps and rough scrubs."},
        {"title": "Blot instead of re-washing",
         "description": "Blotting papers lift shine during the day without stripping the skin.",
         "caution": "Press, don't rub."},
        {"title": "Keep a light moisturizer",
         "description": "Oily skin still needs moisture; a light, oil-free gel or lotion is usually enough.",
         "caution": "Look for 'non-comedogenic' if you break out easily."},
    ],
    "acne-breakouts": [
        {"title": "Hands off spots",
         "description": "Picking or squeezing pushes inflammation deeper and makes marks and scars more likely.",
         "caution": "See a doctor for painful, deep or scarring acne; it responds well to prescription care."},
        {"title": "Wash after sweating",
         "description": "Rinse your face and change out of sweaty clothes soon after exercise.",
         "caution": "Use a gentle cleanser; scrubbing makes breakouts worse."},
        {"title": "Keep what touches your face clean",
         "description": "Change pillowcases often and wipe your phone screen regularly.",
         "caution": "None, but give any change a few weeks before judging it."},
    ],
    "sensitivity": [
        {"title": "Patch test anything new",
         "description": "Try a small amount on the inner forearm for several days before using it on your face.",
         "caution": "Stop at once if you get redness, itching or swelling."},
        {"title": "Fewer, fragrance-free products",
         "description": "A short routine of fragrance-free basics gives irritated skin the least to react to.",
         "caution": "Add one new product at a time."},
        {"title": "Cool compress for flare-ups",
         "description": "A clean cloth soaked in cool water for a few minutes can calm hot, itchy skin.",
         "caution": "Not ice directly on the skin."},
    ],
    "dark-spots": [
        {"title": "Daily sun protection",
         "description": "Shade, a wide-brimmed hat and daily sunscreen stop dark spots getting darker, whatever else you use.",
         "caution": "Reapply sunscreen every two hours outdoors."},
        {"title": "Don't pick spots or scabs",
         "description": "Marks left by spots fade faster when they're left alone.",
         "caution": "Skip lemon juice and other home 'bleaches': they irritate skin and can darken marks in the sun."},
        {"title": "Give it time",
         "description": "Marks usually fade over months, not weeks.",
         "caution": "See a doctor about any spot that changes in size, shape or colour."},
    ],
    "dullness": [
        {"title": "Gentle exfoliation, not too often",
         "description": "Once or twice a week is enough for most skin; more often tends to irritate.",
         "caution": "Skip it on irritated or broken skin."},
        {"title": "Moisturize daily",
         "description": "Well-moisturized skin reflects light more evenly.",
         "caution": "None."},
        {"title": "Sleep and sun protection",
         "description": "Regular sleep and daily sun protection do more for an even tone over time than most products.",
         "caution": "None."},
    ],
}

GENERAL: list[Idea] = [
    {"title": "Lukewarm water and a gentle cleanser",
     "description": "Hot water and harsh soaps strip skin; lukewarm water is kinder for every skin type.",
     "caution": "Pat dry, don't rub."},
    {"title": "Daily sun protection",
     "description": "Shade, clothing and sunscreen protect against the most common cause of skin damage.",
     "caution": "Reapply every two hours outdoors."},
    {"title": "Patch test new products",
     "description": "Try new products on a small patch of skin for a few days first.",
     "caution": "Stop if you get redness or itching."},
]


def ideas_for(concerns: list[str], limit: int = 3) -> list[Idea]:
    """Up to ``limit`` ideas, taking them in turn from each concern, else the general habits."""
    lists = [GUIDE[c] for c in concerns if c in GUIDE]
    if not lists:
        return GENERAL[:limit]
    out, seen = [], set()
    for i in range(max(len(x) for x in lists)):
        for ideas in lists:
            if i < len(ideas) and ideas[i]["title"] not in seen:
                seen.add(ideas[i]["title"])
                out.append(ideas[i])
    return out[:limit]
