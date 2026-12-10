# TaktWerk – Klavier & Schlagzeug MIDI Studio

Interaktiver Echtzeit-MIDI-Trainer für **Roland F107** (Klavier) und **Yamaha DTX6K3-X / DTX-PRO** (E-Drums), optimiert für **MacBook** und **iPad**.

## Funktionen (Phase 1 Prototyp)

- **Klavier-Trainer (Roland F107)**
  - **1-Klick Ansichts-Wechsler:** Klassisches Notenblatt (Violin- & Bassschlüssel), Fallende Balken (Synthesia-Stil) oder beides kombiniert.
  - **Warte-Modus:** Die Noten warten, bis die richtigen Tasten/Akkorde auf dem Roland F107 gedrückt werden – falsche Tasten werden sofort rot auf der Klaviatur und direkt als Geisternote im Notenblatt angezeigt.
  - **Playalong / Timing-Modus & Hand-Isolation:** Übe beidhändig oder isoliere Rechts / Links (die App begleitet die andere Hand automatisch).
- **Schlagzeug-Trainer (Yamaha DTX6K3-X)**
  - **Rudiments, Rhythmus-Pyramide & Playalongs** (inkl. E-Bass/Akkord-Begleitung).
  - **Ansichts-Wechsler:** Klassische 5-Linien Drum-Notation mit `R`/`L`-Handsatz, Akzenten (`>`) & Ghost-Notes `( )` oder **DTX Pad-Lanes** (Highway-Ansicht).
  - **Auto-Speed-Up Tempo-Trainer:** Erhöht das Tempo nach jedem Loop automatisch (z. B. `+4 BPM`).
  - **MIDI-Learn Kalibrierung:** Jedes Pad des Yamaha DTX6K3-X lässt sich mit einem Schlag individuell anlernen.
- **Eigene Stücke laden**
  - Direkter Import von **`.mid` / `.midi`** sowie **`.musicxml` / `.xml`** (Vorstufe für den PDF-zu-Noten OMR-Konverter in Phase 2).

## Lokal auf dem MacBook starten

```bash
npm install
npm run dev -- --host
```

- **Auf dem MacBook:** Öffne die angezeigte Adresse in **Google Chrome** und verbinde dein Roland F107 oder Yamaha DTX-PRO per USB-Kabel (oder Bluetooth-MIDI über *Audio-MIDI-Setup*).
- **Auf dem iPad (im selben WLAN):** Öffne die Netzwerk-Adresse (`http://<MacBook-IP>:5173`) im kostenlosen **WebMIDI Browser** (USB-MIDI) oder **Bluefy** (Bluetooth-MIDI).
