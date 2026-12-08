---
name: rozeber-posledni
description: Celý postup po hovoru jedním příkazem — vezme přepis z Wispr Flow, rozebere ho, ukáže výsledek a po souhlasu ho pošle na web (GitHub → Vercel) i do CRM. Použij, když uživatelka řekne „rozeber poslední hovor", „rozeber hovor s {jméno}" nebo napíše /rozeber-posledni.
---

# /rozeber-posledni {volitelně: jméno klienta nebo číslo schůzky}

Půl-automat: ty děláš všechnu práci, **odesílat ven (GitHub, CRM) smíš jen po výslovném
souhlasu uživatelky**. Python se na tomhle počítači spouští jako `python` (ne `python3`);
před voláním nastav `$env:PYTHONIOENCODING = "utf-8"`.

## 1. Vyber schůzku

```powershell
python scripts/wispr.py
```

- Zadala jméno klienta → najdi ji v seznamu podle názvu schůzky.
- Zadala číslo → použij ho (`--cislo N`).
- Řekla „poslední" nebo nic → nejnovější **prodejní** hovor. Schůzky, které nevypadají jako
  hovor s klientem (kratší než ~10 min, „Team Check-In", „project discussion"), přeskoč
  a řekni, že jsi je přeskočila.
- Když si nejsi jistá, ukaž horní tři a zeptej se jednou.

## 2. Zjisti, který mluvčí je ona

```powershell
python scripts/wispr.py --cislo N --ukaz
```

Z ukázky replik pozná, kdo prodává (ona; vede hovor, ptá se, nabízí). Zjisti i **jméno klienta**
a **slug** (`firma-nebo-prijmeni`, malá písmena bez diakritiky). Kdyby to nebylo jasné, zeptej se.

## 3. Ulož přepis do `_inbox/`

```powershell
python scripts/wispr.py --cislo N --ja {číslo mluvčího} --jmeno Obchodník --klient {Jméno} --slug {slug}
```

Pokud přepis hovoru s tímhle datem a slugem už v `transcripts/` je, nic nepřepisuj a zeptej se.

## 4. Rozbor

Postupuj přesně podle `.claude/skills/analyzuj-call/SKILL.md` (kroky 1–11, včetně
`node scripts/kontrola.mjs` a lead do CRM — krok 11b). Přepis už leží v `_inbox/`.

## 5. Ukaž výsledek a zeptej se

Krátce podle kroku 12 v `analyzuj-call` (skóre, jedna výhra, jedna chyba, cvičení), pak jednou
zprávou **dva dotazy**:

1. **Poslat na web?** → po „ano": `git add data/ prospects/`, commit
   `Rozbor: {Jméno} {datum}`, `git push`. Vercel nasadí zhruba do 2 minut.
2. **Poslat do CRM?** → ukaž náhled `node scripts/crm-sync.mjs crm/{soubor}.json`; po „ano"
   přidej `--ano`.

Bez souhlasu nic neodesílej. Pokud GitHub nebo CRM selže, řekni to a rozbor nech uložený.

## Pravidla

- Ukázkové smyšlené hovory (Lotos, Beauty Point, Novák, Kolář) se do CRM nikdy neposílají.
- Přepisy obsahují osobní údaje klientů — nic z nich neposílej mimo GitHub repo a CRM uživatelky.
- Neměň aplikaci (`app/`, `components/`, `lib/`).
