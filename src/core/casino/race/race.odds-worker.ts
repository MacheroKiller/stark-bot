import { createHorses } from "./race.engine";

declare const self: {
  onmessage: (event: MessageEvent<number>) => void;
  postMessage(value: unknown): void;
};

self.onmessage = (event: MessageEvent<number>) => {
  self.postMessage(createHorses(event.data));
};
