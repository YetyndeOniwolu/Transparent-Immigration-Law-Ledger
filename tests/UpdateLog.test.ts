import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV, bufferCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_LAW_ID = 101;
const ERR_INVALID_PROPOSER = 102;
const ERR_INVALID_CHANGE_DESC = 103;
const ERR_INVALID_HASH = 105;
const ERR_LOG_ALREADY_EXISTS = 106;
const ERR_LOG_NOT_FOUND = 107;
const ERR_AUTHORITY_NOT_VERIFIED = 109;
const ERR_INVALID_PREV_HASH = 110;
const ERR_MAX_LOGS_EXCEEDED = 114;
const ERR_INVALID_LOG_TYPE = 115;
const ERR_INVALID_DETAILS = 116;
const ERR_INVALID_CATEGORY = 118;
const ERR_INVALID_REFERENCE = 119;
const ERR_INVALID_UPDATE_PARAM = 113;

interface LogEntry {
  timestamp: number;
  proposer: string;
  changeDesc: string;
  prevHash: Uint8Array;
  newHash: Uint8Array;
  logType: string;
  details: string;
  status: boolean;
  category: string;
  reference: string;
  version: number;
}

interface LogUpdate {
  updateTimestamp: number;
  updater: string;
  updateDesc: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class UpdateLogMock {
  state: {
    nextLogId: number;
    maxLogsPerLaw: number;
    loggingFee: number;
    authorityContract: string | null;
    logs: Map<string, Map<number, LogEntry>>;
    logSequences: Map<string, number>;
    logUpdates: Map<string, Map<number, LogUpdate>>;
  } = {
    nextLogId: 0,
    maxLogsPerLaw: 1000,
    loggingFee: 100,
    authorityContract: null,
    logs: new Map(),
    logSequences: new Map(),
    logUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextLogId: 0,
      maxLogsPerLaw: 1000,
      loggingFee: 100,
      authorityContract: null,
      logs: new Map(),
      logSequences: new Map(),
      logUpdates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setLoggingFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.loggingFee = newFee;
    return { ok: true, value: true };
  }

  logUpdate(
    lawId: string,
    changeDesc: string,
    prevHash: Uint8Array,
    newHash: Uint8Array,
    logType: string,
    details: string,
    category: string,
    reference: string,
    version: number
  ): Result<number> {
    const currentSeq = this.state.logSequences.get(lawId) ?? 0;
    if (currentSeq >= this.state.maxLogsPerLaw) return { ok: false, value: ERR_MAX_LOGS_EXCEEDED };
    if (!lawId || lawId.length > 100) return { ok: false, value: ERR_INVALID_LAW_ID };
    if (!changeDesc || changeDesc.length > 500) return { ok: false, value: ERR_INVALID_CHANGE_DESC };
    if (prevHash.length !== 32) return { ok: false, value: ERR_INVALID_HASH };
    if (newHash.length !== 32) return { ok: false, value: ERR_INVALID_HASH };
    if (!["amendment", "new-law", "repeal"].includes(logType)) return { ok: false, value: ERR_INVALID_LOG_TYPE };
    if (details.length > 1000) return { ok: false, value: ERR_INVALID_DETAILS };
    if (!category || category.length > 50) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (reference.length > 100) return { ok: false, value: ERR_INVALID_REFERENCE };
    if (version <= 0) return { ok: false, value: ERR_INVALID_UPDATE_PARAM };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };

    if (currentSeq > 0) {
      const logsForLaw = this.state.logs.get(lawId);
      const prevLog = logsForLaw?.get(currentSeq - 1);
      if (!prevLog || !this.buffersEqual(prevLog.newHash, prevHash)) {
        return { ok: false, value: ERR_INVALID_PREV_HASH };
      }
    }

    this.stxTransfers.push({ amount: this.state.loggingFee, from: this.caller, to: this.state.authorityContract });

    if (!this.state.logs.has(lawId)) this.state.logs.set(lawId, new Map());
    const logsForLaw = this.state.logs.get(lawId)!;
    logsForLaw.set(currentSeq, {
      timestamp: this.blockHeight,
      proposer: this.caller,
      changeDesc,
      prevHash,
      newHash,
      logType,
      details,
      status: true,
      category,
      reference,
      version,
    });
    this.state.logSequences.set(lawId, currentSeq + 1);
    return { ok: true, value: currentSeq };
  }

  getLog(lawId: string, sequence: number): LogEntry | null {
    return this.state.logs.get(lawId)?.get(sequence) ?? null;
  }

  updateLog(lawId: string, sequence: number, updateDesc: string): Result<boolean> {
    const logsForLaw = this.state.logs.get(lawId);
    const log = logsForLaw?.get(sequence);
    if (!log) return { ok: false, value: false };
    if (log.proposer !== this.caller) return { ok: false, value: false };
    if (!updateDesc || updateDesc.length > 500) return { ok: false, value: false };

    logsForLaw.set(sequence, { ...log, changeDesc: updateDesc, timestamp: this.blockHeight });
    if (!this.state.logUpdates.has(lawId)) this.state.logUpdates.set(lawId, new Map());
    const updatesForLaw = this.state.logUpdates.get(lawId)!;
    updatesForLaw.set(sequence, {
      updateTimestamp: this.blockHeight,
      updater: this.caller,
      updateDesc,
    });
    return { ok: true, value: true };
  }

  getLogCount(lawId: string): Result<number> {
    return { ok: true, value: this.state.logSequences.get(lawId) ?? 0 };
  }

  checkLogExistence(lawId: string, sequence: number): Result<boolean> {
    return { ok: true, value: !!this.state.logs.get(lawId)?.has(sequence) };
  }

  private buffersEqual(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }
}

describe("UpdateLog Contract Tests", () => {
  let contract: UpdateLogMock;

  beforeEach(() => {
    contract = new UpdateLogMock();
    contract.reset();
  });

  it("logs an update successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash = new Uint8Array(32).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    const result = contract.logUpdate(
      "Law1",
      "Initial law",
      prevHash,
      newHash,
      "new-law",
      "Details here",
      "Immigration",
      "Ref1",
      1
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const log = contract.getLog("Law1", 0);
    expect(log?.changeDesc).toBe("Initial law");
    expect(log?.logType).toBe("new-law");
    expect(log?.category).toBe("Immigration");
    expect(log?.version).toBe(1);
    expect(contract.stxTransfers).toEqual([{ amount: 100, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects log without authority contract", () => {
    const prevHash = new Uint8Array(32).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    const result = contract.logUpdate(
      "Law1",
      "Initial law",
      prevHash,
      newHash,
      "new-law",
      "Details here",
      "Immigration",
      "Ref1",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid law id", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash = new Uint8Array(32).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    const result = contract.logUpdate(
      "",
      "Initial law",
      prevHash,
      newHash,
      "new-law",
      "Details here",
      "Immigration",
      "Ref1",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_LAW_ID);
  });

  it("rejects invalid change desc", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash = new Uint8Array(32).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    const longDesc = "a".repeat(501);
    const result = contract.logUpdate(
      "Law1",
      longDesc,
      prevHash,
      newHash,
      "new-law",
      "Details here",
      "Immigration",
      "Ref1",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CHANGE_DESC);
  });

  it("rejects invalid hash length", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash = new Uint8Array(31).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    const result = contract.logUpdate(
      "Law1",
      "Initial law",
      prevHash,
      newHash,
      "new-law",
      "Details here",
      "Immigration",
      "Ref1",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_HASH);
  });

  it("rejects invalid log type", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash = new Uint8Array(32).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    const result = contract.logUpdate(
      "Law1",
      "Initial law",
      prevHash,
      newHash,
      "invalid",
      "Details here",
      "Immigration",
      "Ref1",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_LOG_TYPE);
  });

  it("rejects mismatched prev hash on subsequent log", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash1 = new Uint8Array(32).fill(0);
    const newHash1 = new Uint8Array(32).fill(1);
    contract.logUpdate(
      "Law1",
      "Initial",
      prevHash1,
      newHash1,
      "new-law",
      "Details",
      "Cat",
      "Ref",
      1
    );
    const wrongPrev = new Uint8Array(32).fill(2);
    const newHash2 = new Uint8Array(32).fill(3);
    const result = contract.logUpdate(
      "Law1",
      "Amendment",
      wrongPrev,
      newHash2,
      "amendment",
      "More details",
      "Cat",
      "Ref2",
      2
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PREV_HASH);
  });

  it("accepts correct prev hash on subsequent log", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash1 = new Uint8Array(32).fill(0);
    const newHash1 = new Uint8Array(32).fill(1);
    contract.logUpdate(
      "Law1",
      "Initial",
      prevHash1,
      newHash1,
      "new-law",
      "Details",
      "Cat",
      "Ref",
      1
    );
    const newHash2 = new Uint8Array(32).fill(3);
    const result = contract.logUpdate(
      "Law1",
      "Amendment",
      newHash1,
      newHash2,
      "amendment",
      "More details",
      "Cat",
      "Ref2",
      2
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);
  });

  it("updates a log successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash = new Uint8Array(32).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    contract.logUpdate(
      "Law1",
      "Initial",
      prevHash,
      newHash,
      "new-law",
      "Details",
      "Cat",
      "Ref",
      1
    );
    const result = contract.updateLog("Law1", 0, "Updated desc");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const log = contract.getLog("Law1", 0);
    expect(log?.changeDesc).toBe("Updated desc");
    const update = contract.state.logUpdates.get("Law1")?.get(0);
    expect(update?.updateDesc).toBe("Updated desc");
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent log", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateLog("Law1", 99, "Updated");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-proposer", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash = new Uint8Array(32).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    contract.logUpdate(
      "Law1",
      "Initial",
      prevHash,
      newHash,
      "new-law",
      "Details",
      "Cat",
      "Ref",
      1
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateLog("Law1", 0, "Updated");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets logging fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setLoggingFee(200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.loggingFee).toBe(200);
    const prevHash = new Uint8Array(32).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    contract.logUpdate(
      "Law1",
      "Initial",
      prevHash,
      newHash,
      "new-law",
      "Details",
      "Cat",
      "Ref",
      1
    );
    expect(contract.stxTransfers).toEqual([{ amount: 200, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects logging fee change without authority", () => {
    const result = contract.setLoggingFee(200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct log count", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash1 = new Uint8Array(32).fill(0);
    const newHash1 = new Uint8Array(32).fill(1);
    contract.logUpdate(
      "Law1",
      "Initial",
      prevHash1,
      newHash1,
      "new-law",
      "Details",
      "Cat",
      "Ref",
      1
    );
    const prevHash2 = newHash1;
    const newHash2 = new Uint8Array(32).fill(2);
    contract.logUpdate(
      "Law1",
      "Amendment",
      prevHash2,
      newHash2,
      "amendment",
      "More",
      "Cat",
      "Ref2",
      2
    );
    const result = contract.getLogCount("Law1");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks log existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const prevHash = new Uint8Array(32).fill(0);
    const newHash = new Uint8Array(32).fill(1);
    contract.logUpdate(
      "Law1",
      "Initial",
      prevHash,
      newHash,
      "new-law",
      "Details",
      "Cat",
      "Ref",
      1
    );
    const result = contract.checkLogExistence("Law1", 0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkLogExistence("Law1", 1);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("rejects log with max logs exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxLogsPerLaw = 1;
    const prevHash1 = new Uint8Array(32).fill(0);
    const newHash1 = new Uint8Array(32).fill(1);
    contract.logUpdate(
      "Law1",
      "Initial",
      prevHash1,
      newHash1,
      "new-law",
      "Details",
      "Cat",
      "Ref",
      1
    );
    const prevHash2 = newHash1;
    const newHash2 = new Uint8Array(32).fill(2);
    const result = contract.logUpdate(
      "Law1",
      "Amendment",
      prevHash2,
      newHash2,
      "amendment",
      "More",
      "Cat",
      "Ref2",
      2
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_LOGS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});