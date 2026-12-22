"""Straight-line distances between wilaya capitals (approximate coordinates)."""
from math import asin, cos, radians, sin, sqrt

WILAYAS: dict[str, tuple[float, float]] = {
    "Adrar": (27.87, -0.29), "Aïn Defla": (36.26, 1.97), "Aïn Témouchent": (35.30, -1.14),
    "Algiers": (36.75, 3.06), "Annaba": (36.90, 7.77), "Batna": (35.56, 6.17),
    "Béchar": (31.62, -2.22), "Béjaïa": (36.75, 5.06), "Biskra": (34.85, 5.73),
    "Blida": (36.47, 2.83), "Bordj Bou Arréridj": (36.07, 4.76), "Bouira": (36.38, 3.90),
    "Boumerdès": (36.77, 3.48), "Chlef": (36.17, 1.33), "Constantine": (36.37, 6.61),
    "Djelfa": (34.67, 3.26), "El Bayadh": (33.68, 1.02), "El Oued": (33.36, 6.86),
    "El Tarf": (36.77, 8.31), "Ghardaïa": (32.49, 3.67), "Guelma": (36.46, 7.43),
    "Illizi": (26.48, 8.47), "Jijel": (36.82, 5.77), "Khenchela": (35.44, 7.14),
    "Laghouat": (33.80, 2.87), "M'Sila": (35.71, 4.54), "Mascara": (35.40, 0.14),
    "Médéa": (36.26, 2.75), "Mila": (36.45, 6.26), "Mostaganem": (35.93, 0.09),
    "Naâma": (33.27, -0.31), "Oran": (35.70, -0.63), "Ouargla": (31.95, 5.33),
    "Oum El Bouaghi": (35.88, 7.11), "Relizane": (35.74, 0.56), "Saïda": (34.83, 0.15),
    "Sétif": (36.19, 5.41), "Sidi Bel Abbès": (35.19, -0.63), "Skikda": (36.88, 6.91),
    "Souk Ahras": (36.29, 7.95), "Tamanrasset": (22.79, 5.53), "Tébessa": (35.40, 8.12),
    "Tiaret": (35.37, 1.32), "Tindouf": (27.67, -8.15), "Tipaza": (36.59, 2.45),
    "Tissemsilt": (35.61, 1.81), "Tizi Ouzou": (36.71, 4.05), "Tlemcen": (34.88, -1.32),
}


def distance_km(a: str, b: str) -> float | None:
    """Great-circle distance, or None when a place is unknown. Road distance is longer."""
    if a not in WILAYAS or b not in WILAYAS:
        return None
    (la1, lo1), (la2, lo2) = WILAYAS[a], WILAYAS[b]
    la1, lo1, la2, lo2 = map(radians, (la1, lo1, la2, lo2))
    h = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
    return round(2 * 6371 * asin(sqrt(h)), 1)
