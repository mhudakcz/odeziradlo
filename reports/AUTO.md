# Automatický režim – výsledky

Vše na syntetických „fotkách z mobilu“ (samples/gen.py), headless Chrome. Automatický režim = žádné ruční zadání, jen Start.

## Detekce TV (IoU čtyřúhelníku proti pravdě)

**60 náhodných fotek místnosti, každá zvlášť bez historie:** průměr 0.964, medián 0.996, IoU ≥ 0,9: 95.0 %, ≥ 0,8: 95.0 %, nenalezeno: 1× · 115.3 ms/snímek (plné hledání, desktop Chrome)

| Sezení (25 snímků, se sledováním) | ø IoU | medián | IoU ≥ 0,9 | zamčeno od snímku | ms/snímek (ø) | ms – jen ověření |
|---|---|---|---|---|---|---|
| R1 zblízka, skoro zepředu | 0.974 | 0.962 | 100.0 % | 2. | 109.3 | 86.8 |
| R2 šikmo zleva + lampa | 0.977 | 0.974 | 100.0 % | 2. | 95.4 | 74 |
| R3 z gauče, daleko + okno | 0.978 | 0.978 | 100.0 % | 2. | 103.5 | 78.1 |
| R4 šikmo zprava, odlesk, moaré, rozmazané | 0.973 | 0.987 | 100.0 % | 2. | 95.6 | 72.6 |
| R5 mobil na výšku | 0.972 | 0.972 | 100.0 % | 2. | 98.5 | 78.1 |
| R6 tma, přeexponovaná obrazovka | 0.995 | 0.996 | 100.0 % | 2. | 98.8 | 75.7 |

| Staré úrovně (fotka TV, jednotlivě) | ø IoU | IoU ≥ 0,9 |
|---|---|---|
| L1 | 0.975 | 100.0 % |
| L2 | 0.975 | 100.0 % |
| L3 | 0.984 | 100.0 % |
| L4 | 0.976 | 96.0 % |

Čisté screenshoty bez TV (L0): detektor „něco“ našel v 9/25 snímků (pak čte nalezenou plochu – u screenshotu skoro celý obraz, neškodí).

Fotky s IoU < 0,9: D29.jpg (0.792; natočení -17°, TV 67 % šířky, lamp+shelf), D34.jpg (0; natočení 32°, TV 32 % šířky, shelf+picture+lamp), D47.jpg (0.695; natočení 1°, TV 71 % šířky, lamp+shelf)

## End-to-end: přečtený dialog a SMS

Znaky = průměrná znaková přesnost nejlepšího záznamu k repliky (8 replik, 3 SMS). „Nalezeno“ = repliky s přesností ≥ 80 %.

| Sada | Auto: repliky | Auto: znaky | Auto: SMS | Auto: čas | Ruční rohy: repliky | Ruční: znaky | Ruční: SMS |
|---|---|---|---|---|---|---|---|
| R1 | 8/8 | 98.2 % | 3/3 (100.0 %) | 36.9 s | 7/8 | 86.9 % | 3/3 (100.0 %) |
| R2 | 7/8 | 85.5 % | 3/3 (100.0 %) | 26.8 s | 8/8 | 96.7 % | 3/3 (94.9 %) |
| R3 | 8/8 | 99.0 % | 2/3 (87.5 %) | 38 s | 8/8 | 99.3 % | 1/3 (83.6 %) |
| R4 | 6/8 | 80.6 % | 0/3 (0.0 %) | 46 s | 8/8 | 94.0 % | 0/3 (0.0 %) |
| R5 | 8/8 | 99.1 % | 3/3 (100.0 %) | 33.2 s | 8/8 | 97.2 % | 3/3 (100.0 %) |
| R6 | 5/8 | 68.5 % | 3/3 (93.9 %) | 49.4 s | 5/8 | 68.3 % | 2/3 (76.4 %) |
| L0 | 8/8 | 96.9 % | 3/3 (100.0 %) | 28.7 s | 8/8 | 96.7 % | 3/3 (100.0 %) |
| L1 | 8/8 | 98.2 % | 3/3 (100.0 %) | 38.6 s | 7/8 | 87.2 % | 3/3 (100.0 %) |
| L2 | 8/8 | 99.5 % | 3/3 (100.0 %) | 34.1 s | 8/8 | 99.7 % | 3/3 (93.9 %) |
| L3 | 5/8 | 67.7 % | 0/3 (0.0 %) | 47.2 s | 7/8 | 88.1 % | 0/3 (0.0 %) |
| L4 | 0/8 | 0.0 % | 0/3 (0.0 %) | 41.2 s | 0/8 | 0.0 % | 0/3 (0.0 %) |

Ruční rohy: u R1–R6 = stejná aplikace v ručním režimu s rohy z pravdy (snímek 0) a výchozími oblastmi; u L0–L4 = původní výsledek ručního režimu před touto změnou (reports/e2e-manual-puvodni.json).

## Ukázky (automatický režim)

### R1

- 97.1 % — ∅: Oh, you Rnally woke up! The village elder wants to see you right away.
- 98.2 % — ∅: Me said the old bridge to the Forest collapsed last night.
- 97.6 % — Elder Toma: Traveler, our supplies are running low. Please bring three sacks oF Aour From the mill.
- 95.0 % — Elder Toma: Be careful near the river. Wolves hove been seen ofFter sunset.
- 98.1 % — ∅: I will wait For you aot the inn. Don't Forget the lantern!
- 100.0 % — Lucia: We need a car that nobody will recognize. Something boring.
- 100.0 % — Jason: Boring I can do. Give me an hour and meet me at the marina.
- 100.0 % — Lucia: And keep your phone on this time. I'm serious.
- SMS 100.0 % — Cal: Hey, the boat guy wants cash only.
- SMS 100.0 % — Cal: Meet him at pier 9 after midnight.
- SMS 100.0 % — Cal: Don't bring Jason's cousin again.

### R2

- 98.5 % — ∅: Oh, You finally woke up! The village elder wants to see you right awcy.:
- 96.5 % — Na: He scald the old bridge to the Forest collapsed last night.
- 97.6 % — ∅: Traveler, our supplies are running low. Please bring three sacks of Rour From the mill
- 98.3 % — ∅: Ee careful near the river. Wolves have been seen after sunset.
- 98.1 % — Mra: I will wait For you ot the inn. Don't Forget the lantern!
- 89.5 % — ∅: LUCIA" We need a car that nobody will recognize. Something boring.
- 98.2 % — Jascn: Boring I can do: Give me an hour;jand meet me at the marina:
- 7.0 % — Mra: I will wait For you ot the inn. Don't Forget the lantern!
- SMS 100.0 % — Cal: Hey, the boat guy wants cash only.
- SMS 100.0 % — Cal: Meet him at pier 9 after midnight.
- SMS 100.0 % — Cal: Don't bring Jason's cousin again,

### R3

- 94.1 % — ∅: Oh, you Rnally woke up! The village elder wants to see you right I away.
- 100.0 % — ∅: He said the old bridge to the Forest collapsed last night.
- 97.6 % — ∅: Traveler, our supplies are running low. Please bring three sacks of Aour From the mill.
- 100.0 % — ∅: Be careful near the river. Wolves have been seen after sunset,
- 100.0 % — ∅: I will wait For you at the inn. Don't Forget the lantern!
- 100.0 % — Lucia: We need a car that nobody will recognize. Something boring.
- 100.0 % — Jason: Boring I can do. Give me an hour and meet me at the marina.
- 100.0 % — Lucia: And keep your phone on this time. I'm serious.
- SMS 93.8 % — Cal: Mey the boast guy wants cash only.
- SMS 78.8 % — Ca: Meet lym at prer 9 after meadreght
- SMS 90.0 % — Cal: Don't bring Jason's COUSIN AQEN.

### R4

- 88.2 % — ∅: Oh, you Anally woke up! The village sider wants To see you "ght away. I
- 93.0 % — ∅: Ne said the old bridge to the Forest collapsed nat Nght.
- 95.3 % — ∅: Traveler, our supplies are running low. Pease bring three socks of Aour From the mill
- 28.3 % — Lucia: We need a car thot nobody wil recogne Sometnng borng
- 90.7 % — Mira: J will walt For you ot the inn. Don't Forget the intern
- 87.7 % — Lucia: We need a car thot nobody wil recogne Sometnng borng
- 89.5 % — Jason: Boring 1 €an do Give me an hout and meet me at the Marna I:
- 72.1 % — ∅: LUCIA ANd keep yout phone on thes trne I'm secous.
- SMS 0.0 % — (nic)
- SMS 0.0 % — (nic)
- SMS 0.0 % — (nic)

### R5

- 97.1 % — ∅: Oh. you Rnally woke up! The village elder wants to see you right away.
- 100.0 % — ∅: He said the old bridge to the Forest collapsed last night.
- 97.6 % — ∅: Traveler, our supplies are running low. Please bring three sacks of Aour From the mill.
- 98.3 % — Elder Toma: B8¢ careful near the river. Wolves have been seen after sunset.
- 100.0 % — ∅: I will wait For you at the inn. Don't Forget the lantern!
- 100.0 % — Lucia: We need a car that nobody will recognize. Something boring.
- 100.0 % — Jason: Boring I can do. Give me an hour and meet me at the marina.
- 100.0 % — Lucia: And keep your phone on this time. I'm serious.
- SMS 100.0 % — Cal: Hey, the boat guy wants cash only.
- SMS 100.0 % — Cal: Meet him at pier 9 after midnight.
- SMS 100.0 % — Cal: Don't bring Jason's cousin again,

### R6

- 97.1 % — ∅: Oh. you Rnally woke up! The village elder wants to see you right: away.
- 100.0 % — ∅: He said the old bridge to the Forest collapsed last night.
- 96.5 % — ∅: Traveler, our supplies are running low. Please bring three socks of Aour From the mill.
- 100.0 % — ∅: Be careful near the river. Wolves have been seen after sunset.
- 96.3 % — ∅: I will walt For you ot the inn. Don't Forget the lantern!
- 21.1 % — ∅: Be careful near the river. Wolves have been seen after sunset.
- 29.8 % — ∅: I will walt For you ot the inn. Don't Forget the lantern!
- 7.0 % — ∅: I will walt For you ot the inn. Don't Forget the lantern!
- SMS 100.0 % — Cal: Hey, the boat guy wants cash only.
- SMS 81.8 % — Cal: Meet vm at pler 9 after meadnught
- SMS 100.0 % — Cal: Don't bring Jason's COUSIN again,

### L0

- 97.1 % — ∅: Oh, you Anally woke up! The village elder wants to see you right away.
- 96.5 % — ∅: Me said the old bridge to the Forest collapsed lost night.
- 97.6 % — Elder Tomo: Troveler, our supplies are running low. Please bring three socks oF Flour From the mill.
- 93.3 % — ∅: Be coreful near the river. Wolves hove been seen after sunset. I
- 98.1 % — ∅: I will wait For you at the inn. Don't Forget the lontern!
- 100.0 % — Lucia: We need a car that nobody will recognize. Something boring.
- 93.0 % — Jason: Boring I can do. Give me an hour and meet me at the MEIER
- 100.0 % — Lucia: And keep your phone on this time. I'm serious.
- SMS 100.0 % — Cal: Hey, the boat guy wants cash only.
- SMS 100.0 % — Cal: Meet him at pier 9 after midnight.
- SMS 100.0 % — Cal: Don't bring Jason's cousin again.

### L1

- 94.1 % — ∅: Oh, you Anally woke up! The villoge elder wants to see you right awoy.
- 98.2 % — ∅: Me said the old bridge to the Forest collapsed last night.
- 98.8 % — Elder Toma: Traveler, our supplies are running low. Please bring three socks of Flour From the mill.
- 96.7 % — Eider Toma: Be coreFul near the river. Wolves hove been seen after sunset.
- 98.1 % — ∅: I will wait For you ot the inn. Don't Forget the lantern!
- 100.0 % — Lucia: We need a car that nobody will recognize. Something boring.
- 100.0 % — Jason: Boring I can do. Give me an hour and meet me at the marina.
- 100.0 % — Lucia: And keep your phone on this time. I'm serious.
- SMS 100.0 % — Cal: Hey, the boat guy wants cash only.
- SMS 100.0 % — Cal: Meet him at pier 9 after midnight.
- SMS 100.0 % — Cal: Don't bring Jason's cousin again.

### L2

- 97.1 % — ∅: Oh, you Rnally woke up! The village elder wants to see you right away.
- 100.0 % — ∅: He said the old bridge to the Forest collapsed last night.
- 98.8 % — ∅: Traveler, our supplies are running low. Please bring three sacks of four From the mill.
- 100.0 % — Elder Toma: Be careful near the river. Wolves have been seen after sunset.
- 100.0 % — ∅: I will wait For you at the inn. Don't Forget the lantern!
- 100.0 % — Lucia: We need a car that nobody will recognize. Something boring.
- 100.0 % — Jason: Boring I can do. Give me an hour and meet me at the marina.
- 100.0 % — Lucia: And keep your phone on this time. I'm serious.
- SMS 100.0 % — Cal: Hey, the boat guy wants cash only.
- SMS 100.0 % — Cal: Meet him at pier 9 after midnight,
- SMS 100.0 % — Cal: Don't bring Jason's Cousin again.

### L3

- 29.4 % — ∅: I will wait For you at the inn. Don't Forget the lantern
- 98.2 % — ∅: He said the old bridge to the Forest collnpsed last night.
- 97.6 % — ∅: Traveler, our supplies are running low. Please bring three sacks of Rour From the mill
- 26.7 % — ∅: He said the old bridge to the Forest collnpsed last night.
- 100.0 % — ∅: I will wait For you at the inn. Don't Forget the lantern
- 89.5 % — Lucia: We need a car that nobody wihltecognize Sometheng boring i
- 93.0 % — Jason: Boring I can do. Give me an hout and mee! me at the mating
- 7.0 % — ∅: I will wait For you at the inn. Don't Forget the lantern
- SMS 0.0 % — (nic)
- SMS 0.0 % — (nic)
- SMS 0.0 % — (nic)

### L4

- 0.0 % — (nic)
- 0.0 % — (nic)
- 0.0 % — (nic)
- 0.0 % — (nic)
- 0.0 % — (nic)
- 0.0 % — (nic)
- 0.0 % — (nic)
- 0.0 % — (nic)
- SMS 0.0 % — (nic)
- SMS 0.0 % — (nic)
- SMS 0.0 % — (nic)

