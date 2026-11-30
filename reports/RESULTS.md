# Výsledky testů

## Benchmark OCR (jeden snímek na repliku, 8 replik + 1 snímek telefonu se 3 zprávami)

| Úroveň | Narovnání | Režim | Znaky dialog | Slova dialog | Mluvčí | Znaky SMS |
|---|---|---|---|---|---|---|
| L0 | – | adaptive | 93.1 % | 80.6 % | 37.5 % | 100.0 % |
| L0 | – | otsu | 93.5 % | 80.9 % | 50.0 % | 100.0 % |
| L0 | – | gray | 88.4 % | 56.8 % | 37.5 % | 100.0 % |
| L0 | – | ensemble | 95.8 % | 86.3 % | 62.5 % | 100.0 % |
| L1 | homografie | adaptive | 94.9 % | 88.3 % | 37.5 % | 100.0 % |
| L1 | homografie | otsu | 92.0 % | 79.6 % | 25.0 % | 100.0 % |
| L1 | homografie | gray | 92.3 % | 67.4 % | 50.0 % | 100.0 % |
| L1 | homografie | ensemble | 96.6 % | 90.5 % | 37.5 % | 100.0 % |
| L1 | jen výřez | adaptive | 85.8 % | 87.9 % | 37.5 % | 100.0 % |
| L1 | jen výřez | otsu | 93.3 % | 82.5 % | 50.0 % | 100.0 % |
| L1 | jen výřez | gray | 93.7 % | 66.5 % | 62.5 % | 100.0 % |
| L1 | jen výřez | ensemble | 96.8 % | 92.2 % | 62.5 % | 100.0 % |
| L2 | homografie | adaptive | 77.3 % | 82.2 % | 0.0 % | 0.0 % |
| L2 | homografie | otsu | 99.1 % | 96.2 % | 37.5 % | 94.8 % |
| L2 | homografie | gray | 97.3 % | 84.9 % | 37.5 % | 100.0 % |
| L2 | homografie | ensemble | 99.3 % | 98.3 % | 37.5 % | 100.0 % |
| L2 | jen výřez | adaptive | 93.1 % | 88.1 % | 37.5 % | 0.0 % |
| L2 | jen výřez | otsu | 99.3 % | 98.3 % | 37.5 % | 0.0 % |
| L2 | jen výřez | gray | 96.8 % | 86.8 % | 25.0 % | 0.0 % |
| L2 | jen výřez | ensemble | 99.3 % | 98.3 % | 37.5 % | 0.0 % |
| L3 | homografie | adaptive | 51.5 % | 47.0 % | 12.5 % | 0.0 % |
| L3 | homografie | otsu | 89.8 % | 69.4 % | 50.0 % | 0.0 % |
| L3 | homografie | gray | 96.7 % | 90.7 % | 50.0 % | 0.0 % |
| L3 | homografie | ensemble | 96.7 % | 90.7 % | 50.0 % | 0.0 % |
| L3 | jen výřez | adaptive | 48.9 % | 44.0 % | 0.0 % | 0.0 % |
| L3 | jen výřez | otsu | 86.2 % | 63.7 % | 37.5 % | 0.0 % |
| L3 | jen výřez | gray | 95.8 % | 86.3 % | 37.5 % | 0.0 % |
| L3 | jen výřez | ensemble | 95.3 % | 86.3 % | 37.5 % | 0.0 % |
| L4 | homografie | adaptive | 13.1 % | 1.3 % | 0.0 % | 0.0 % |
| L4 | homografie | otsu | 23.6 % | 6.1 % | 0.0 % | 0.0 % |
| L4 | homografie | gray | 26.6 % | 6.3 % | 12.5 % | 0.0 % |
| L4 | homografie | ensemble | 21.9 % | 5.4 % | 0.0 % | 0.0 % |
| L4 | jen výřez | adaptive | 20.3 % | 0.0 % | 0.0 % | 0.0 % |
| L4 | jen výřez | otsu | 10.9 % | 0.9 % | 0.0 % | 0.0 % |
| L4 | jen výřez | gray | 10.6 % | 0.0 % | 0.0 % | 0.0 % |
| L4 | jen výřez | ensemble | 16.9 % | 0.0 % | 0.0 % | 0.0 % |

Parametry úrovní: L1 1920×1080, skew 0.04, rot 1°, blur 0.7, šum 4, moaré 0.05, odlesk 0.25, JPEG q85; L2 1280×720, skew 0.08, rot 2.5°, blur 1.1, šum 8, moaré 0.1, odlesk 0.45, JPEG q60; L3 960×540, skew 0.13, rot 4°, blur 1.5, šum 12, moaré 0.15, odlesk 0.6, JPEG q45; L4 720×405, skew 0.17, rot 6°, blur 1.9, šum 16, moaré 0.2, odlesk 0.75, JPEG q32

## Celá aplikace (E2E, testovací režim, 25 snímků na úroveň, stabilizace N=2)

| Úroveň | Repliky ≥80 % | Ø přesnost znaků | Mluvčí | SMS ≥80 % | Řádky navíc | Čas |
|---|---|---|---|---|---|---|
| L0 | 8/8 | 96.7 % | 5/8 | 3/3 | 0 | 59.4 s |
| L1 | 7/8 | 87.2 % | 3/8 | 3/3 | 0 | 91.6 s |
| L2 | 8/8 | 99.7 % | 3/8 | 3/3 | 0 | 157.5 s |
| L3 | 7/8 | 88.1 % | 3/8 | 0/3 | 0 | 43.6 s |
| L4 | 0/8 | 0.0 % | 0/8 | 0/3 | 0 | 45.6 s |

### L0 – přečteno vs. pravda

- 95.6 % — **čteno:** ∅: Oh, you Rnally woke up! The villoge elder wants to see you right away.  
  **pravda:** Mira: Oh, you finally woke up! The village elder wants to see you right away.
- 98.2 % — **čteno:** ∅: Me said the old bridge to the Forest collapsed last night.  
  **pravda:** Mira: He said the old bridge to the forest collapsed last night.
- 95.3 % — **čteno:** Elder Toma: Troveler, our supplies are running low. Please bring three socks of Aour From the mill.  
  **pravda:** Elder Toma: Traveler, our supplies are running low. Please bring three sacks of flour from the mill.
- 98.3 % — **čteno:** Elder Tomo: Be careful near the river. Wolves hove been seen after sunset.  
  **pravda:** Elder Toma: Be careful near the river. Wolves have been seen after sunset.
- 100.0 % — **čteno:** ∅: I will wait For you at the inn. Don't Forget the lantern!  
  **pravda:** Mira: I will wait for you at the inn. Don't forget the lantern!
- 100.0 % — **čteno:** Lucia: We need a car that nobody will recognize. Something boring.  
  **pravda:** Lucia: We need a car that nobody will recognize. Something boring.
- 100.0 % — **čteno:** Jason: Boring I can do. Give me an hour and meet me at the marina.  
  **pravda:** Jason: Boring I can do. Give me an hour and meet me at the marina.
- 86.0 % — **čteno:** Lucia: And keep your phonejon this time. I'm serious? SR I  
  **pravda:** Lucia: And keep your phone on this time. I'm serious.
- SMS 100.0 % — **čteno:** Cal: Hey, the boat guy wants cash only.  
  **pravda:** Cal: Hey, the boat guy wants cash only.
- SMS 100.0 % — **čteno:** Cal: Meet him at pier 9 after midnight.  
  **pravda:** Cal: Meet him at pier 9 after midnight.
- SMS 100.0 % — **čteno:** Cal: Don't bring Jason's cousin again.  
  **pravda:** Cal: Don't bring Jason's cousin again.

### L1 – přečteno vs. pravda

- 95.6 % — **čteno:** ∅: Oh, you Anally woke up! The village elder wants to see you right awoy.  
  **pravda:** Mira: Oh, you finally woke up! The village elder wants to see you right away.
- 100.0 % — **čteno:** ∅: He said the old bridge to the Forest collapsed last night.  
  **pravda:** Mira: He said the old bridge to the forest collapsed last night.
- 100.0 % — **čteno:** Elder Toma: Traveler, our supplies are running low. Please bring three sacks of flour From the mill.  
  **pravda:** Elder Toma: Traveler, our supplies are running low. Please bring three sacks of flour from the mill.
- 96.7 % — **čteno:** Elder Toma: Be careful near the river. Wolves hove been seen ofter sunset.  
  **pravda:** Elder Toma: Be careful near the river. Wolves have been seen after sunset.
- 98.1 % — **čteno:** ∅: I will wait For you ot the inn. Don't Forget the lantern!  
  **pravda:** Mira: I will wait for you at the inn. Don't forget the lantern!
- 100.0 % — **čteno:** Lucia: We need a car that nobody will recognize. Something boring.  
  **pravda:** Lucia: We need a car that nobody will recognize. Something boring.
- 100.0 % — **čteno:** Rrr: Boring I can do. Give me an hour and meet me at the marina.  
  **pravda:** Jason: Boring I can do. Give me an hour and meet me at the marina.
- 7.0 % — **čteno:** ∅: I will wait For you ot the inn. Don't Forget the lantern!  
  **pravda:** Lucia: And keep your phone on this time. I'm serious.
- SMS 100.0 % — **čteno:** Cal: Hey, the boat guy wants cash only.  
  **pravda:** Cal: Hey, the boat guy wants cash only.
- SMS 100.0 % — **čteno:** Cal: Meet him at pier 9 after midnight.  
  **pravda:** Cal: Meet him at pier 9 after midnight.
- SMS 100.0 % — **čteno:** Cal: Don't bring Jason's cousin again.  
  **pravda:** Cal: Don't bring Jason's cousin again.

### L2 – přečteno vs. pravda

- 100.0 % — **čteno:** ∅: Oh, you finally woke up! The village elder wants to see you right away.  
  **pravda:** Mira: Oh, you finally woke up! The village elder wants to see you right away.
- 100.0 % — **čteno:** ∅: He said the old bridge to the Forest collapsed last night.  
  **pravda:** Mira: He said the old bridge to the forest collapsed last night.
- 97.6 % — **čteno:** ∅: Traveler, our supplies are running low. Please bring three sacks of Aour From the mill.  
  **pravda:** Elder Toma: Traveler, our supplies are running low. Please bring three sacks of flour from the mill.
- 100.0 % — **čteno:** ∅: Be careful near the river. Wolves have been seen after sunset.  
  **pravda:** Elder Toma: Be careful near the river. Wolves have been seen after sunset.
- 100.0 % — **čteno:** ∅: I will wait For you at the inn. Don't Forget the lantern!  
  **pravda:** Mira: I will wait for you at the inn. Don't forget the lantern!
- 100.0 % — **čteno:** Lucia: We need a car that nobody will recognize. Something boring.  
  **pravda:** Lucia: We need a car that nobody will recognize. Something boring.
- 100.0 % — **čteno:** Jason: Boring I can do. Give me an hour and meet me at the marina.  
  **pravda:** Jason: Boring I can do. Give me an hour and meet me at the marina.
- 100.0 % — **čteno:** Lucia: And keep your phone on this time. I'm serious.  
  **pravda:** Lucia: And keep your phone on this time. I'm serious.
- SMS 96.9 % — **čteno:** Cal: Hey, the boast guy wants cash only.  
  **pravda:** Cal: Hey, the boat guy wants cash only.
- SMS 84.8 % — **čteno:** Cal: Meet him at pier 9 after mudrugint.  
  **pravda:** Cal: Meet him at pier 9 after midnight.
- SMS 100.0 % — **čteno:** Cal: Don't bring Jason's COUSIN again.  
  **pravda:** Cal: Don't bring Jason's cousin again.

### L3 – přečteno vs. pravda

- 27.9 % — **čteno:** ∅: Be careful near the river Wolves have Deen seen after sunset.  
  **pravda:** Mira: Oh, you finally woke up! The village elder wants to see you right away.
- 98.2 % — **čteno:** ∅: He said the old bridge to the Forest collopsed last night  
  **pravda:** Mira: He said the old bridge to the forest collapsed last night.
- 97.6 % — **čteno:** Sider Tome: Traveler, our supplies are running low. Please bring three sacks of Aour From the mill  
  **pravda:** Elder Toma: Traveler, our supplies are running low. Please bring three sacks of flour from the mill.
- 98.3 % — **čteno:** ∅: Be careful near the river Wolves have Deen seen after sunset.  
  **pravda:** Elder Toma: Be careful near the river. Wolves have been seen after sunset.
- 98.1 % — **čteno:** ∅: I will walt For you at the inn. Don't Forget the lantern  
  **pravda:** Mira: I will wait for you at the inn. Don't forget the lantern!
- 96.5 % — **čteno:** Lucia: We need a cai that nobody wili recognize Something boring  
  **pravda:** Lucia: We need a car that nobody will recognize. Something boring.
- 93.0 % — **čteno:** Jason: Boring I can do Grve me an hou! and meet me at the mana  
  **pravda:** Jason: Boring I can do. Give me an hour and meet me at the marina.
- 95.3 % — **čteno:** Ea: And keep your phone on this tyme I'M setious  
  **pravda:** Lucia: And keep your phone on this time. I'm serious.
- SMS 0.0 % — **čteno:** (nic)  
  **pravda:** Cal: Hey, the boat guy wants cash only.
- SMS 0.0 % — **čteno:** (nic)  
  **pravda:** Cal: Meet him at pier 9 after midnight.
- SMS 0.0 % — **čteno:** (nic)  
  **pravda:** Cal: Don't bring Jason's cousin again.

### L4 – přečteno vs. pravda

- 0.0 % — **čteno:** (nic)  
  **pravda:** Mira: Oh, you finally woke up! The village elder wants to see you right away.
- 0.0 % — **čteno:** (nic)  
  **pravda:** Mira: He said the old bridge to the forest collapsed last night.
- 0.0 % — **čteno:** (nic)  
  **pravda:** Elder Toma: Traveler, our supplies are running low. Please bring three sacks of flour from the mill.
- 0.0 % — **čteno:** (nic)  
  **pravda:** Elder Toma: Be careful near the river. Wolves have been seen after sunset.
- 0.0 % — **čteno:** (nic)  
  **pravda:** Mira: I will wait for you at the inn. Don't forget the lantern!
- 0.0 % — **čteno:** (nic)  
  **pravda:** Lucia: We need a car that nobody will recognize. Something boring.
- 0.0 % — **čteno:** (nic)  
  **pravda:** Jason: Boring I can do. Give me an hour and meet me at the marina.
- 0.0 % — **čteno:** (nic)  
  **pravda:** Lucia: And keep your phone on this time. I'm serious.
- SMS 0.0 % — **čteno:** (nic)  
  **pravda:** Cal: Hey, the boat guy wants cash only.
- SMS 0.0 % — **čteno:** (nic)  
  **pravda:** Cal: Meet him at pier 9 after midnight.
- SMS 0.0 % — **čteno:** (nic)  
  **pravda:** Cal: Don't bring Jason's cousin again.

## Video (L2 jako webm, krokování 0,5 s)

11 řádků:

- dialog||Oh, you Rnally woke up! The village elder wants to see you right away.
- dialog||He said the old bridge to the Forest collapsed last night.
- dialog|Elder Toma|Traveler, our supplies are running low. Please bring three sacks of Aour From the mill.
- dialog|Elder Toma|Be careful near the river. Wolves have been seen after sunset.
- dialog||I willwait For you at the inn. Don't Forget the lantern!
- dialog|Lucia|We need a car. that nobody,willrecognize. Something boring.
- phone|Cal|Hey, the boat guy wants cash only.
- dialog|Jason|Boring I can do. Give me an hour and meet me at the marina.
- phone|Cal|Meet him at pier 9 after midnight.
- dialog|Lucia|And keep your phone on this time. I'm serious.
- phone|Cal|Don't bring Jason's COUSIN AGN.

## LLM (mock)

Požadavek šel na `https://llm.mock.invalid/v1/chat/completions`, hlavička Authorization odeslána: true, model gpt-4o-mini.
Ukázka promptu:

```
Záznam:
#1 [00:07] Oh, you finally woke up! The village elder wants to see you right away.
#2 [00:12] He said the old bridge to the Forest collapsed last night.
#3 [00:17] Traveler, our supplies are running low. Please bring three sacks of Aour From the mill.
#4 [00:25] Be careful near the river. Wolves have been seen after sunset.
#5 [00:33] I will wait For you at the inn. Don't Forget the lantern!
#6 [00:46] Lucia: We need a car that nobody will recognize. Something boring.
#7 [00:47] [TELEFON od Cal] Hey, the boast guy wants cash only.
#8 [00:49] Jason: Boring I can do. Give me an hour and 
```

## Automatický režim (detekce TV)

Výsledky automatického režimu (detekce TV, IoU, end-to-end bez ručního zadání vs. ruční rohy) jsou v [AUTO.md](AUTO.md).
