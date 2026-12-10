import type { MidiDeviceSummary } from '../types/music';

export interface IncomingMidiNoteEvent {
  type: 'noteon' | 'noteoff';
  note: number;
  velocity: number; // 0..1
  rawVelocity: number; // 0..127
  channel: number;
  deviceName: string;
}

type MidiListener = (event: IncomingMidiNoteEvent) => void;
type DeviceListener = (devices: MidiDeviceSummary[], supported: boolean, error?: string) => void;

class StudioMidiManager {
  private access: MIDIAccess | null = null;
  private noteListeners: Set<MidiListener> = new Set();
  private deviceListeners: Set<DeviceListener> = new Set();
  private hiHatPedalClosed = false;
  public supported = typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
  public lastError: string | undefined;

  public async init(): Promise<void> {
    if (!this.supported) {
      this.notifyDevices([]);
      return;
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.lastError = undefined;
      this.bindInputs();
      this.access.onstatechange = () => {
        this.bindInputs();
      };
    } catch (err) {
      this.lastError =
        err instanceof Error
          ? err.message
          : 'MIDI-Zugriff wurde vom Browser blockiert. Bitte Berechtigung erlauben.';
      this.notifyDevices([]);
    }
  }

  private bindInputs(): void {
    if (!this.access) return;
    const summaries: MidiDeviceSummary[] = [];

    this.access.inputs.forEach((input) => {
      summaries.push({
        id: input.id,
        name: input.name || 'Unbekanntes MIDI-Gerät',
        manufacturer: input.manufacturer || '',
        state: input.state,
      });

      input.onmidimessage = (msg: MIDIMessageEvent) => {
        if (!msg.data || msg.data.length < 2) return;
        const status = msg.data[0];
        const data1 = msg.data[1];
        const data2 = msg.data.length > 2 ? msg.data[2] : 0;

        const command = status & 0xf0;
        const channel = (status & 0x0f) + 1;

        // Track Yamaha DTX-PRO Hi-Hat Foot Controller (CC 4)
        if (command === 0xb0 && data1 === 4) {
          this.hiHatPedalClosed = data2 > 64;
          return;
        }

        if (command === 0x90 && data2 > 0) {
          // If Yamaha DTX sends bow note 46 while pedal is pressed down, respect closed state
          let resolvedNote = data1;
          if (channel === 10 && data1 === 46 && this.hiHatPedalClosed) {
            resolvedNote = 42;
          }

          this.emitNote({
            type: 'noteon',
            note: resolvedNote,
            velocity: Math.min(1, Math.max(0.05, data2 / 127)),
            rawVelocity: data2,
            channel,
            deviceName: input.name || 'MIDI Input',
          });
        } else if (command === 0x80 || (command === 0x90 && data2 === 0)) {
          this.emitNote({
            type: 'noteoff',
            note: data1,
            velocity: 0,
            rawVelocity: 0,
            channel,
            deviceName: input.name || 'MIDI Input',
          });
        }
      };
    });

    this.notifyDevices(summaries);
  }

  public onMidiNote(listener: MidiListener): () => void {
    this.noteListeners.add(listener);
    return () => this.noteListeners.delete(listener);
  }

  public onDevicesChange(listener: DeviceListener): () => void {
    this.deviceListeners.add(listener);
    if (this.access) {
      const list: MidiDeviceSummary[] = [];
      this.access.inputs.forEach((i) =>
        list.push({
          id: i.id,
          name: i.name || 'MIDI Input',
          manufacturer: i.manufacturer || '',
          state: i.state,
        }),
      );
      listener(list, this.supported, this.lastError);
    } else {
      listener([], this.supported, this.lastError);
    }
    return () => this.deviceListeners.delete(listener);
  }

  private emitNote(evt: IncomingMidiNoteEvent): void {
    this.noteListeners.forEach((fn) => fn(evt));
  }

  private notifyDevices(devices: MidiDeviceSummary[]): void {
    this.deviceListeners.forEach((fn) => fn(devices, this.supported, this.lastError));
  }
}

export const midiManager = new StudioMidiManager();
