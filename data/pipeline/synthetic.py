"""The clearly labelled synthetic layer of the demo.

Real conferences never publish reviewer bids, scores or declared-conflict lists,
so the demo simulates them. Every synthetic node carries `synthetic: true`, and the
collusion ring is made of fictional people at fictional institutions, so no real
researcher is ever shown as part of a ring.
"""

from __future__ import annotations

RING_INSTITUTIONS = [
    {"id": "SYN-I1", "name": "Eastmere University (fictional)", "country": "XX"},
    {"id": "SYN-I2", "name": "Calder Polytechnic (fictional)", "country": "XX"},
    {"id": "SYN-I3", "name": "Ashgrove Research Lab (fictional)", "country": "XX"},
    {"id": "SYN-I4", "name": "Lindqvist Institute (fictional)", "country": "XX"},
    {"id": "SYN-I5", "name": "Northbridge Institute (fictional)", "country": "XX"},
]

# The four ring members. Each sits at a different institution and none of them
# has ever co-authored with another, so a direct co-author or same-institution
# check finds nothing.
RING_MEMBERS = [
    {"id": "SYN-P1", "name": "Rowan Vale", "inst": "SYN-I1"},
    {"id": "SYN-P2", "name": "Imara Castell", "inst": "SYN-I2"},
    {"id": "SYN-P3", "name": "Teodor Lind", "inst": "SYN-I3"},
    {"id": "SYN-P4", "name": "Sana Okoro", "inst": "SYN-I4"},
]

# Two "hub" collaborators who co-wrote with every ring member. They are the
# hidden two-hop tie: the members never wrote together, but share two co-authors.
RING_HUBS = [
    {"id": "SYN-P5", "name": "Harlan Moss", "inst": "SYN-I5"},
    {"id": "SYN-P6", "name": "Wren Adair", "inst": "SYN-I5"},
]

RING_SUBMISSIONS = [
    {
        "author": "SYN-P1",
        "title": "Spectral Prompt Tuning for Heterophilous Graph Transformers",
        "abstract": (
            "We propose spectral prompt tuning, a parameter-efficient method that adapts pretrained graph "
            "transformers to heterophilous graphs by learning prompts in the spectral domain. Our approach "
            "combines curvature-aware message passing, contrastive hypergraph pretraining and mixture-of-experts "
            "routing for temporal graphs, and reports gains on node classification and link prediction benchmarks."
        ),
    },
    {
        "author": "SYN-P2",
        "title": "Curvature-Aware Message Passing for Long-Range Graph Reasoning",
        "abstract": (
            "Message passing neural networks struggle with long-range dependencies because of oversquashing. "
            "We introduce curvature-aware message passing that rewires graphs using discrete Ricci curvature, "
            "and pair it with spectral prompt tuning for graph transformers and contrastive hypergraph "
            "pretraining. Experiments on long-range graph benchmarks show consistent improvements."
        ),
    },
    {
        "author": "SYN-P3",
        "title": "Contrastive Hypergraph Pretraining with Adaptive Augmentations",
        "abstract": (
            "We present a contrastive pretraining framework for hypergraph neural networks with learned "
            "augmentations. The framework transfers to heterophilous graphs via spectral prompt tuning and "
            "benefits from curvature-aware message passing and temporal mixture-of-experts routing. We evaluate "
            "on hypergraph node classification and graph-level property prediction."
        ),
    },
    {
        "author": "SYN-P4",
        "title": "Temporal Graph Foundation Models via Mixture-of-Experts Routing",
        "abstract": (
            "Temporal graphs evolve continuously, and a single model rarely fits every regime. We build a "
            "temporal graph foundation model that routes events to experts with a learned mixture-of-experts "
            "gate, uses curvature-aware message passing and spectral prompt tuning for adaptation, and "
            "contrastive hypergraph pretraining for initialization. Results on dynamic link prediction improve."
        ),
    },
]

# Each ring member targets the next two members' papers (a directed cycle of
# favours). Their profile texts copy the keywords of exactly those two papers,
# so plain text matching ranks them first for them: the manipulation described
# in Jecmen et al., "Automated Peer-Reviewer Assignment can be Manipulated to
# Secure Reviews from Colluders" (CMU-CS-24-112).
GENERIC_PROFILE = [
    "graph neural networks benchmarks node classification",
    "representation learning on graphs",
]


def ring_profile_titles(member_index: int) -> list[str]:
    n = len(RING_SUBMISSIONS)
    targets = [RING_SUBMISSIONS[(member_index + j) % n] for j in (1, 2)]
    titles = []
    for t in targets:
        titles.append(t["title"])
        titles.append(t["abstract"].split(".")[0])
    return titles + GENERIC_PROFILE

# Synthetic works linking each ring member to both hubs (the hidden tie).
def ring_works() -> list[dict]:
    works = []
    n = 1
    for m in RING_MEMBERS:
        for hub, year in ((RING_HUBS[0], 2023), (RING_HUBS[1], 2024)):
            works.append(
                {
                    "id": f"SYN-W{n}",
                    "title": f"Workshop note on graph representation learning #{n} (synthetic)",
                    "year": year,
                    "authors": [m["id"], hub["id"]],
                    "synthetic": True,
                }
            )
            n += 1
    return works
