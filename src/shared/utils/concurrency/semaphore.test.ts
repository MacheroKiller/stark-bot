import { describe, expect, test } from "bun:test";
import { Semaphore, SemaphoreFullError } from "./semaphore";

const tick = () => new Promise((r) => setTimeout(r, 5));

describe("Semaphore", () => {
  test("limits concurrency and runs everything", async () => {
    const sem = new Semaphore(2);
    let active = 0;
    let peak = 0;
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        sem.run(async () => {
          active++;
          peak = Math.max(peak, active);
          await tick();
          active--;
          return i;
        }),
      ),
    );
    expect(results).toEqual([0, 1, 2, 3, 4, 5]);
    expect(peak).toBe(2);
    expect(sem.running).toBe(0);
  });

  test("releases the slot when a task throws", async () => {
    const sem = new Semaphore(1);
    await expect(
      sem.run(async () => Promise.reject(new Error("x"))),
    ).rejects.toThrow("x");
    expect(await sem.run(async () => "ok")).toBe("ok");
  });

  test("refuses when the queue is full", async () => {
    const sem = new Semaphore(1, 1);
    const first = sem.run(tick);
    const second = sem.run(tick);
    await expect(sem.run(tick)).rejects.toBeInstanceOf(SemaphoreFullError);
    await Promise.all([first, second]);
  });
});
