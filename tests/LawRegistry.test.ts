// tests/law-registry.test.ts
import { describe, it, expect, beforeEach } from "vitest";

type Law = {
  title: string;
  jurisdiction: string;
  category: string;
  currentVersion: number;
  contentHash: string;
  status: string;
  createdAt: number;
  createdBy: string;
  lastUpdatedAt: number;
  lastUpdatedBy: string;
};

type LawVersion = {
  title: string;
  contentHash: string;
  previousHash: string | null;
  updatedAt: number;
  updatedBy: string;
  changeNote: string;
  ipfsCid: string | null;
};

const ERR_NOT_AUTHORIZED = 100;
const ERR_LAW_NOT_FOUND = 101;
const ERR_ALREADY_EXISTS = 110;

class LawRegistryMock {
  owner: string = "ST1OWNER";
  caller: string = "ST1OWNER";
  blockHeight: number = 1000;
  updaterNonce: number = 0;

  laws = new Map<string, Law>();
  history = new Map<string, LawVersion>();
  slugToId = new Map<string, number>();

  reset() {
    this.laws.clear();
    this.history.clear();
    this.slugToId.clear();
    this.updaterNonce = 0;
    this.blockHeight = 1000;
    this.caller = this.owner;
  }

  private hash(buff: string): string {
    return buff; // In real use, this would be sha256
  }

  registerLaw(
    lawId: number,
    slug: string,
    title: string,
    jurisdiction: string,
    category: string,
    contentHash: string,
    changeNote: string,
    ipfsCid?: string
  ): { ok: true; value: number } | { ok: false; value: number } {
    if (this.caller !== this.owner) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (lawId <= 0) return { ok: false, value: 102 };
    if (this.laws.has(lawId.toString())) return { ok: false, value: ERR_ALREADY_EXISTS };
    if (this.slugToId.has(slug)) return { ok: false, value: ERR_ALREADY_EXISTS };

    const key = lawId.toString();
    this.laws.set(key, {
      title,
      jurisdiction,
      category,
      currentVersion: 1,
      contentHash: this.hash(contentHash),
      status: "active",
      createdAt: this.blockHeight,
      createdBy: this.caller,
      lastUpdatedAt: this.blockHeight,
      lastUpdatedBy: this.caller,
    });

    const histKey = `${lawId}-1`;
    this.history.set(histKey, {
      title,
      contentHash: this.hash(contentHash),
      previousHash: null,
      updatedAt: this.blockHeight,
      updatedBy: this.caller,
      changeNote,
      ipfsCid: ipfsCid || null,
    });

    this.slugToId.set(slug, lawId);
    this.updaterNonce++;
    return { ok: true, value: lawId };
  }

  updateLawContent(
    lawId: number,
    newTitle: string,
    newContentHash: string,
    changeNote: string,
    ipfsCid?: string
  ): { ok: true; value: number } | { ok: false; value: number } {
    if (this.caller !== this.owner) return { ok: false, value: ERR_NOT_AUTHORIZED };

    const lawKey = lawId.toString();
    const law = this.laws.get(lawKey);
    if (!law) return { ok: false, value: ERR_LAW_NOT_FOUND };

    const nextVersion = law.currentVersion + 1;
    const previousHash = law.contentHash;

    this.laws.set(lawKey, {
      ...law,
      title: newTitle,
      contentHash: this.hash(newContentHash),
      currentVersion: nextVersion,
      lastUpdatedAt: this.blockHeight++,
      lastUpdatedBy: this.caller,
    });

    const histKey = `${lawId}-${nextVersion}`;
    this.history.set(histKey, {
      title: newTitle,
      contentHash: this.hash(newContentHash),
      previousHash,
      updatedAt: this.blockHeight,
      updatedBy: this.caller,
      changeNote,
      ipfsCid: ipfsCid || null,
    });

    this.updaterNonce++;
    return { ok: true, value: nextVersion };
  }

  getLaw(lawId: number): Law | null {
    return this.laws.get(lawId.toString()) || null;
  }

  getLawVersion(lawId: number, version: number): LawVersion | null {
    return this.history.get(`${lawId}-${version}`) || null;
  }

  getCurrentVersion(lawId: number): number | null {
    const law = this.laws.get(lawId.toString());
    return law ? law.currentVersion : null;
  }

  getUpdaterNonce(): number {
    return this.updaterNonce;
  }
}

describe("LawRegistry Core Contract", () => {
  let registry: LawRegistryMock;

  beforeEach(() => {
    registry = new LawRegistryMock();
    registry.reset();
  });

  it("registers a new law successfully", () => {
    const result = registry.registerLaw(
      1,
      "visa-2025-act",
      "Immigration Visa Reform Act 2025",
      "United States",
      "Visa Policy",
      "0xabc123",
      "Initial publication of visa law",
      "QmXyz..."
    );

    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);

    const law = registry.getLaw(1);
    expect(law?.title).toBe("Immigration Visa Reform Act 2025");
    expect(law?.jurisdiction).toBe("United States");
    expect(law?.currentVersion).toBe(1);
    expect(law?.status).toBe("active");
  });

  it("prevents duplicate law-id registration", () => {
    registry.registerLaw(1, "visa-act", "Act 1", "US", "Visa", "0x1", "First");
    const result = registry.registerLaw(1, "another", "Act 2", "US", "Visa", "0x2", "Second");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ALREADY_EXISTS);
  });

  it("prevents duplicate slug", () => {
    registry.registerLaw(1, "unique-slug", "Law 1", "US", "Visa", "0x1", "First");
    const result = registry.registerLaw(2, "unique-slug", "Law 2", "US", "Visa", "0x2", "Second");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ALREADY_EXISTS);
  });

  it("updates law content and increments version correctly", () => {
    registry.registerLaw(1, "visa-act", "Original Title", "US", "Visa", "0xold", "Initial");

    const update = registry.updateLawContent(
      1,
      "Updated Visa Act 2025",
      "0xnewhash",
      "Emergency amendment due to policy change"
    );

    expect(update.ok).toBe(true);
    expect(update.value).toBe(2);

    const law = registry.getLaw(1);
    expect(law?.title).toBe("Updated Visa Act 2025");
    expect(law?.currentVersion).toBe(2);
    expect(law?.contentHash).toBe("0xnewhash");

    const v1 = registry.getLawVersion(1, 1);
    const v2 = registry.getLawVersion(1, 2);

    expect(v1?.contentHash).toBe("0xold");
    expect(v2?.contentHash).toBe("0xnewhash");
    expect(v2?.previousHash).toBe("0xold");
  });

  it("maintains full version history", () => {
    registry.registerLaw(1, "law1", "V1", "US", "Visa", "hash1", "First");
    registry.updateLawContent(1, "V2", "hash2", "Second update");
    registry.updateLawContent(1, "V3", "hash3", "Third update");

    expect(registry.getCurrentVersion(1)).toBe(3);
    expect(registry.getLawVersion(1, 1)?.title).toBe("V1");
    expect(registry.getLawVersion(1, 2)?.title).toBe("V2");
    expect(registry.getLawVersion(1, 3)?.title).toBe("V3");
  });

  it("blocks unauthorized registration", () => {
    registry.caller = "ST1HACKER";
    const result = registry.registerLaw(99, "bad", "Bad Law", "US", "Visa", "0xbad", "Malicious");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("blocks unauthorized updates", () => {
    registry.registerLaw(1, "good", "Good Law", "US", "Visa", "0x1", "First");
    registry.caller = "ST1HACKER";
    const result = registry.updateLawContent(1, "Hacked", "0xhacked", "Compromised");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("increments updater nonce on every change", () => {
    const initial = registry.getUpdaterNonce();
    registry.registerLaw(1, "l1", "Law1", "US", "Visa", "h1", "Init");
    expect(registry.getUpdaterNonce()).toBe(initial + 1);

    registry.updateLawContent(1, "Law1 v2", "h2", "Update");
    expect(registry.getUpdaterNonce()).toBe(initial + 2);
  });

  it("retrieves law by slug correctly", () => {
    registry.registerLaw(5, "permanent-residency-2025", "PR Act", "US", "Residency", "0xpr", "Init");
    expect(registry.slugToId.get("permanent-residency-2025")).toBe(5);
  });
});