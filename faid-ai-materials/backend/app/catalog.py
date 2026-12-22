"""Every material the app knows, in one place.

To add a material, add one entry here and restore the demo data (or start with an
empty database). The API, the matching rules and the interface all read this list.
Prices are starting assumptions in DZD, not market data. They can be edited in Settings.
"""
from dataclasses import dataclass, field

FAMILIES = {"wood": "Wood", "aluminium": "Aluminium", "acrylic": "Acrylic", "leather": "Leather", "fabric": "Fabric", "glass": "Glass"}
FINISHES = {
    "raw": "Raw", "laminated": "Laminated", "veneered": "Veneered", "painted": "Painted", "varnished": "Varnished", "stained": "Stained",
    "mill": "Mill finish", "brushed": "Brushed", "anodised": "Anodised", "coated": "Coated",
    "clear": "Clear", "coloured": "Coloured", "frosted": "Frosted", "mirror": "Mirror", "tempered": "Tempered",
    "smooth": "Smooth", "suede": "Suede", "embossed": "Embossed", "plain": "Plain", "patterned": "Patterned",
}
UNCUTTABLE = {"tempered"}  # tempered glass shatters when cut, so it is only used at its own size
WOOD_FINISHES = ("raw", "laminated", "veneered", "painted", "varnished", "stained")


@dataclass(frozen=True)
class Spec:
    name: str
    family: str
    swatch: str                      # colour shown in the interface
    density: float | None            # kg/m3. None when the material is sold by weight per m2
    price: float                     # new, DZD per m2 at `ref_gauge`
    carbon: float | None             # kgCO2e/kg of new material, None when no source was found
    recycling: str
    ref_gauge: float = 18            # thickness or weight that the price refers to
    gauges: tuple = (10, 16, 18, 22, 27)
    unit: str = "mm"                 # "mm" (thickness) or "g/m²" (fabric weight)
    tolerance: float = 3             # largest accepted difference, in the same unit
    price_by_gauge: bool = True      # does twice the thickness cost twice as much?
    kerf_cm: float = 0.4             # width lost to each cut
    finishes: tuple = WOOD_FINISHES
    scrap_dzd_kg: float = 0          # what a scrap dealer may pay
    replaces: dict = field(default_factory=dict)  # material it may stand in for -> share of the material points
    uses: tuple = ("shelves, doors or sides", "drawer sides, plinths, battens or frames", "blocks, templates or craft work")
    warning: str = ""


CATALOG: dict[str, Spec] = {
    "mdf": Spec("MDF", "wood", "#b08d63", 750, 1600, 0.857, "Contains resin. Send it to a panel recycler, and never burn it in the open.",
                replaces={"particleboard": 0.55, "wood_panel": 0.6, "plywood": 0.45}),
    "plywood": Spec("Plywood", "wood", "#dfc08f", 600, 2900, 0.682, "Contains glue. Chip it for panels or packaging, and never burn it in the open.",
                    replaces={"wood_panel": 0.6, "mdf": 0.45}),
    "solid_wood": Spec("Solid wood", "wood", "#a8733f", 600, 5200, 0.263, "Untreated pieces can become animal bedding, mulch or energy wood.",
                       replaces={"other_wood": 0.6}),
    "particleboard": Spec("Particleboard", "wood", "#c9a56e", 680, 1100, 0.664, "Contains resin. Send it to a panel recycler, and never burn it in the open.",
                          replaces={"mdf": 0.55, "wood_panel": 0.7}),
    "wood_panel": Spec("Faced panel", "wood", "#f1efe8", 690, 1700, None, "The coating limits recycling. Ask the recycler before you deliver it.",
                       replaces={"mdf": 0.6, "particleboard": 0.7, "plywood": 0.6}),
    "other_wood": Spec("Other wood", "wood", "#8d6a45", 550, 1500, None, "Remove nails and metal first, then chip it.", replaces={"solid_wood": 0.6}),
    "aluminium": Spec("Aluminium", "aluminium", "#b9c0c4", 2700, 5000, 6.669, "Aluminium can be melted again and again. Keep it clean and sell it to a scrap dealer.",
                      ref_gauge=2, gauges=(1, 1.5, 2, 3, 5), tolerance=0.5, finishes=("mill", "brushed", "anodised", "coated"), scrap_dzd_kg=150,
                      uses=("panels, fascias or cladding", "brackets, strips, trims or plates", "tags, spacers or small brackets"),
                      warning="Edges are sharp. Wear gloves."),
    "acrylic": Spec("Acrylic", "acrylic", "#2a86bd", 1190, 4500, None, "Keep it apart from other plastics. A specialised recycler can turn it back into new acrylic.",
                    ref_gauge=3, gauges=(2, 3, 4, 5, 8), tolerance=1, kerf_cm=0.3, finishes=("clear", "coloured", "frosted", "mirror"), replaces={"glass": 0.5},
                    uses=("signs, screens or display fronts", "holders, stands or small signs", "letters, key rings or samples")),
    "leather": Spec("Leather", "leather", "#7a4524", 900, 3500, None, "Few recyclers take leather. Offer small pieces to craft workers or schools first.",
                    ref_gauge=1.5, gauges=(1, 1.2, 1.5, 2, 3), tolerance=0.5, price_by_gauge=False, kerf_cm=0, finishes=("smooth", "suede", "embossed"),
                    uses=("bags, seats or upholstery panels", "straps, wallets or patches", "key rings, tabs or trims")),
    "fabric": Spec("Fabric", "fabric", "#2f5d74", None, 900, None, "Clean fabric can be shredded for padding or wiping cloths.",
                   ref_gauge=300, gauges=(120, 200, 300, 400, 600), unit="g/m²", tolerance=80, price_by_gauge=False, kerf_cm=0,
                   finishes=("plain", "patterned", "coated"),
                   uses=("cushions, curtains or upholstery", "bags, linings or cushion parts", "patches, trims or samples")),
    "glass": Spec("Glass", "glass", "#a9cfc2", 2500, 2200, 1.437, "Keep window glass apart from bottles and ceramics, and take it to a glass collector.",
                  ref_gauge=4, gauges=(3, 4, 5, 6, 8), tolerance=0.5, kerf_cm=0, finishes=("clear", "frosted", "coloured", "mirror", "tempered"),
                  uses=("table tops, doors or shelves", "picture frames, small shelves or cabinet panes", "coasters, samples or mosaic"),
                  warning="Wear cut-resistant gloves and eye protection."),
}
