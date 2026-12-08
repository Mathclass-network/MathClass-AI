import { beforeEach, describe, expect, it } from "vitest";

import {
  SEND_LIMIT,
  clearSendLog,
  readSends,
  recordSend,
  sendLimitReason,
} from "@/lib/send-budget";

beforeEach(() => {
  localStorage.clear();
  clearSendLog();
});

describe("local send budget", () => {
  it("allows a normal conversation and remembers sends across a reload", () => {
    const now = 1_000_000;
    expect(sendLimitReason(now)).toBeNull();
    recordSend(now);
    recordSend(now + 1_000);

    expect(readSends(now + 2_000)).toHaveLength(2);
  });

  it("stops a burst at the limit", () => {
    const now = 2_000_000;
    for (let index = 0; index < SEND_LIMIT.limit; index++) recordSend(now + index);

    expect(readSends(now + SEND_LIMIT.limit)).toHaveLength(SEND_LIMIT.limit);
    expect(sendLimitReason(now + SEND_LIMIT.limit)).toMatch(/Try again in about/);
  });

  it("frees the window again once the sends age out", () => {
    const now = 3_000_000;
    for (let index = 0; index < SEND_LIMIT.limit; index++) recordSend(now);

    expect(sendLimitReason(now + SEND_LIMIT.windowMs + 1)).toBeNull();
  });
});
