import { beforeEach, describe, expect, it } from "vitest";

import {
  readSendUsage,
  readSends,
  recordSend,
  sendLimitReason,
  clearSendLog,
} from "@/lib/send-budget";

beforeEach(() => {
  localStorage.clear();
  clearSendLog();
});

describe("local send budget", () => {
  it("allows two messages then holds the 4-minute window", () => {
    const now = 1_000_000;
    expect(sendLimitReason(now)).toBeNull();
    recordSend(now);
    recordSend(now + 1_000);

    expect(readSends(now + 2_000)).toHaveLength(2);
    expect(sendLimitReason(now + 2_000)).toMatch(/2 messages every 4 minutes/);
  });

  it("counts every limit from the same log", () => {
    const now = 1_500_000;
    recordSend(now);
    recordSend(now + 1_000);

    expect(
      readSendUsage(now + 2_000).map((window) => [window.id, window.used, window.limit]),
    ).toEqual([
      ["burst", 2, 2],
      ["hour", 2, 8],
      ["day", 2, 20],
    ]);
  });

  it("stops at the hourly cap even when the burst window is clear", () => {
    const now = 2_000_000;
    // One send every 7 minutes: never a burst, all eight inside the hour.
    for (let index = 0; index < 8; index++) recordSend(now + index * 7 * 60_000);

    const last = now + 7 * 7 * 60_000;
    expect(sendLimitReason(last)).toMatch(/this hour/);
    expect(readSendUsage(last).find((window) => window.id === "hour")?.used).toBe(8);
  });

  it("stops at the daily cap", () => {
    const now = 3_000_000;
    for (let index = 0; index < 20; index++) recordSend(now + index * 10 * 60_000);

    const last = now + 20 * 10 * 60_000;
    expect(sendLimitReason(last)).toMatch(/for the day/);
    expect(readSendUsage(last).find((window) => window.id === "day")?.used).toBe(20);
  });

  it("frees the short window once the sends age out", () => {
    const now = 4_000_000;
    recordSend(now);
    recordSend(now);

    expect(sendLimitReason(now + 4 * 60_000 + 1)).toBeNull();
  });
});
