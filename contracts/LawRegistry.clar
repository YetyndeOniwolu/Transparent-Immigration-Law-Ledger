;; contracts/law-registry.clar
(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-LAW-NOT-FOUND u101)
(define-constant ERR-INVALID-LAW-ID u102)
(define-constant ERR-INVALID-TITLE u103)
(define-constant ERR-INVALID-CONTENT u104)
(define-constant ERR-INVALID-JURISDICTION u105)
(define-constant ERR-INVALID-CATEGORY u106)
(define-constant ERR-INVALID-VERSION u107)
(define-constant ERR-UPDATER-NOT-ALLOWED u108)
(define-constant ERR-HASH-MISMATCH u109)
(define-constant ERR-ALREADY-EXISTS u110)

(define-data-var contract-owner principal tx-sender)
(define-data-var updater-nonce uint u0)

(define-map laws
  { law-id: uint }
  {
    title: (string-utf8 256),
    jurisdiction: (string-ascii 64),
    category: (string-ascii 64),
    current-version: uint,
    content-hash: (buff 32),
    status: (string-ascii 32),
    created-at: uint,
    created-by: principal,
    last-updated-at: uint,
    last-updated-by: principal
  }
)

(define-map law-history
  { law-id: uint, version: uint }
  {
    title: (string-utf8 256),
    content-hash: (buff 32),
    previous-hash: (optional (buff 32)),
    updated-at: uint,
    updated-by: principal,
    change-note: (string-utf8 512),
    ipfs-cid: (optional (string-ascii 128))
  }
)

(define-map law-id-by-slug
  (string-ascii 128)
  uint
)

(define-read-only (get-law (law-id uint))
  (map-get? laws { law-id: law-id })
)

(define-read-only (get-law-by-slug (slug (string-ascii 128)))
  (map-get? law-id-by-slug slug)
)

(define-read-only (get-law-version (law-id uint) (version uint))
  (map-get? law-history { law-id: law-id, version: version })
)

(define-read-only (get-current-version (law-id uint))
  (match (map-get? laws { law-id: law-id })
    law (some (get current-version law))
    none
  )
)

(define-read-only (get-latest-law-info (law-id uint))
  (match (map-get? laws { law-id: law-id })
    law (some {
      law-id: law-id,
      title: (get title law),
      jurisdiction: (get jurisdiction law),
      category: (get category law),
      version: (get current-version law),
      content-hash: (get content-hash law),
      status: (get status law),
      created-at: (get created-at law),
      last-updated-at: (get last-updated-at law)
    })
    none
  )
)

(define-private (is-contract-owner)
  (is-eq tx-sender (var-get contract-owner))
)

(define-private (is-authorized-updater)
  (or (is-contract-owner) (is-eq tx-sender (as-contract tx-sender)))
)

(define-public (register-law
  (law-id uint)
  (slug (string-ascii 128))
  (title (string-utf8 256))
  (jurisdiction (string-ascii 64))
  (category (string-ascii 64))
  (content-hash (buff 32))
  (change-note (string-utf8 512))
  (ipfs-cid (optional (string-ascii 128))))
  (let ((exists (map-get? laws { law-id: law-id })))
    (asserts! (is-authorized-updater) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-none exists) (err ERR-ALREADY-EXISTS))
    (asserts! (> law-id u0) (err ERR-INVALID-LAW-ID))
    (asserts! (> (len title) u0) (err ERR-INVALID-TITLE))
    (asserts! (> (len jurisdiction) u0) (err ERR-INVALID-JURISDICTION))
    (asserts! (> (len category) u0) (err ERR-INVALID-CATEGORY))
    (asserts! (is-some (map-get? law-id-by-slug slug)) (err ERR-ALREADY-EXISTS))

    (map-set laws
      { law-id: law-id }
      {
        title: title,
        jurisdiction: jurisdiction,
        category: category,
        current-version: u1,
        content-hash: content-hash,
        status: "active",
        created-at: block-height,
        created-by: tx-sender,
        last-updated-at: block-height,
        last-updated-by: tx-sender
      }
    )

    (map-set law-history
      { law-id: law-id, version: u1 }
      {
        title: title,
        content-hash: content-hash,
        previous-hash: none,
        updatedudine: block-height,
        updated-by: tx-sender,
        change-note: change-note,
        ipfs-cid: ipfs-cid
      }
    )

    (map-set law-id-by-slug slug law-id)
    (var-set updater-nonce (+ (var-get updater-nonce) u1))
    (print { event: "law-registered", law-id: law-id, version: u1 })
    (ok law-id))
)

(define-public (update-law-content
  (law-id uint)
  (new-title (string-utf8 256))
  (new-content-hash (buff 32))
  (change-note (string-utf8 512))
  (ipfs-cid (optional (string-ascii 128))))
  (let (
    (current-law (unwrap! (map-get? laws { law-id: law-id }) (err ERR-LAW-NOT-FOUND)))
    (current-version (get current-version current-law))
    (next-version (+ current-version u1))
    (previous-hash (get content-hash current-law))
  )
    (asserts! (is-authorized-updater) (err ERR-NOT-AUTHORIZED))
    (asserts! (> (len new-title) u0) (err ERR-INVALID-TITLE))

    (map-set laws
      { law-id: law-id }
      (merge current-law {
        title: new-title,
        content-hash: new-content-hash,
        current-version: next-version,
        last-updated-at: block-height,
        last-updated-by: tx-sender
      })
    )

    (map-set law-history
      { law-id: law-id, version: next-version }
      {
        title: new-title,
        content-hash: new-content-hash,
        previous-hash: (some previous-hash),
        updated-at: block-height,
        updated-by: tx-sender,
        change-note: change-note,
        ipfs-cid: ipfs-cid
      }
    )

    (var-set updater-nonce (+ (var-get updater-nonce) u1))
    (print { event: "law-updated", law-id: law-id, version: next-version, hash: new-content-hash })
    (ok next-version))
)

(define-public (deactivate-law (law-id uint))
  (let ((law (unwrap! (map-get? laws { law-id: law-id }) (err ERR-LAW-NOT-FOUND))))
    (asserts! (is-contract-owner) (err ERR-NOT-AUTHORIZED))
    (map-set laws
      { law-id: law-id }
      (merge law { status: "inactive", last-updated-at: block-height }))
    (ok true))
)

(define-public (transfer-ownership (new-owner principal))
  (begin
    (asserts! (is-contract-owner) (err ERR-NOT-AUTHORIZED))
    (var-set contract-owner new-owner)
    (ok true))
)

(define-read-only (get-updater-nonce)
  (var-get updater-nonce)
)

(define-read-only (verify-content-integrity (law-id uint) (version uint) (expected-hash (buff 32)))
  (match (map-get? law-history { law-id: law-id, version: version })
    entry (is-eq (get content-hash entry) expected-hash)
    false
  )
)