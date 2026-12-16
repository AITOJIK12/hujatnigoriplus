"""The school journal's subject order. Extra activities do not count as core subjects."""
MOTHER = "Забони модарӣ"
SCRIPT = "Алифбо ва матни ниёгон"
LITERATURE = "Адабиёт"
RUS = "Забони русӣ"
FOREIGN = "Забони хориҷӣ"
HISTORY = "Таърихи халқи тоҷик"
WORLD = "Таърихи умумӣ"
MATH = "Математика"
BIO = "Биология"
GEO = "География"
ART = "Санъати тасвирӣ"
TECH = "Технология (Таълими меҳнат)"
MUSIC = "Суруд ва мусиқӣ"
IT = "Технологияи иттилоотӣ"
PE = "Тарбияи ҷисмонӣ"
LAW = "Асосҳои давлат ва ҳуқуқ"
ALG = "Алгебра"
GEOM = "Геометрия"
PHYS = "Физика"
DRAFT = "Нақшакашӣ"
CHEM = "Химия"
L = [MOTHER, LITERATURE, RUS, FOREIGN, HISTORY, WORLD]
EXT = [MOTHER, SCRIPT, *L[1:]]
SCI = [ALG, GEOM, PHYS]
END = [TECH, IT, PE]
LOW = [ART, TECH, MUSIC, IT, PE]
UPPER = [*L, "Ҳуқуқи инсон", "Маърифати оиладорӣ", *SCI, "Астрономия", CHEM, BIO, GEO, TECH, IT, "Омодагии ибтидоии ҳарбӣ", PE]
SUBJECTS = {
    5: [*L, MATH, BIO, *LOW],
    6: [*L, MATH, BIO, GEO, *LOW],
    7: [*EXT, *SCI, BIO, GEO, *END],
    8: [*EXT, LAW, *SCI, DRAFT, CHEM, BIO, GEO, *END],
    9: [*L, "Таърихи дин", LAW, *SCI, DRAFT, CHEM, BIO, GEO, "Экология", *END],
    10: UPPER,
    11: UPPER,
}
EXTRA = ["Соатҳои тарбиявӣ", "Тарзи ҳаёти солим", "Қоидаҳои ҳаракат дар роҳ"]
ALIASES = {"Забони тоҷикӣ": MOTHER, "Технология": TECH, "Таълими меҳнат": TECH,
           "Технологияи духтарона": TECH, "Информатика": IT, "Технологияи иттилооти": IT,
           "IT": IT, "Таърихи тоҷик": HISTORY, "Мусиқӣ": MUSIC, "Санъат": ART,
           "Математикаи синфи 5": MATH, "Забони англисӣ": FOREIGN}
