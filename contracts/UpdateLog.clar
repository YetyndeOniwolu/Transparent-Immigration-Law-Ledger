(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-LAW-ID u101)
(define-constant ERR-INVALID-PROPOSER u102)
(define-constant ERR-INVALID-CHANGE-DESC u103)
(define-constant ERR-INVALID-TIMESTAMP u104)
(define-constant ERR-INVALID-HASH u105)
(define-constant ERR-LOG-ALREADY-EXISTS u106)
(define-constant ERR-LOG-NOT-FOUND u107)
(define-constant ERR-INVALID-SEQUENCE u108)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u109)
(define-constant ERR-INVALID-PREV-HASH u110)
(define-constant ERR-INVALID-NEW-HASH u111)
(define-constant ERR-UPDATE-NOT-ALLOWED u112)
(define-constant ERR-INVALID-UPDATE-PARAM u113)
(define-constant ERR-MAX-LOGS-EXCEEDED u114)
(define-constant ERR-INVALID-LOG-TYPE u115)
(define-constant ERR-INVALID-DETAILS u116)
(define-constant ERR-INVALID-STATUS u117)
(define-constant ERR-INVALID-CATEGORY u118)
(define-constant ERR-INVALID-REFERENCE u119)
(define-constant ERR-INVALID-VERSION u120)

(define-data-var next-log-id uint u0)
(define-data-var max-logs-per-law uint u1000)
(define-data-var logging-fee uint u100)
(define-data-var authority-contract (optional principal) none)

(define-map logs
  { law-id: (string-utf8 100), sequence: uint }
  {
    timestamp: uint,
    proposer: principal,
    change-desc: (string-utf8 500),
    prev-hash: (buff 32),
    new-hash: (buff 32),
    log-type: (string-utf8 50),
    details: (string-utf8 1000),
    status: bool,
    category: (string-utf8 50),
    reference: (string-utf8 100),
    version: uint
  }
)

(define-map log-sequences
  (string-utf8 100)
  uint)

(define-map log-updates
  { law-id: (string-utf8 100), sequence: uint }
  {
    update-timestamp: uint,
    updater: principal,
    update-desc: (string-utf8 500)
  }
)

(define-read-only (get-log (law-id (string-utf8 100)) (sequence uint))
  (map-get? logs { law-id: law-id, sequence: sequence })
)

(define-read-only (get-log-sequence (law-id (string-utf8 100)))
  (default-to u0 (map-get? log-sequences law-id))
)

(define-read-only (get-log-update (law-id (string-utf8 100)) (sequence uint))
  (map-get? log-updates { law-id: law-id, sequence: sequence })
)

(define-read-only (is-log-registered (law-id (string-utf8 100)) (sequence uint))
  (is-some (map-get? logs { law-id: law-id, sequence: sequence }))
)

(define-private (validate-law-id (id (string-utf8 100)))
  (if (and (> (len id) u0) (<= (len id) u100))
      (ok true)
      (err ERR-INVALID-LAW-ID))
)

(define-private (validate-proposer (p principal))
  (if (not (is-eq p tx-sender))
      (err ERR-INVALID-PROPOSER)
      (ok true))
)

(define-private (validate-change-desc (desc (string-utf8 500)))
  (if (and (> (len desc) u0) (<= (len desc) u500))
      (ok true)
      (err ERR-INVALID-CHANGE-DESC))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-hash (h (buff 32)))
  (if (is-eq (len h) u32)
      (ok true)
      (err ERR-INVALID-HASH))
)

(define-private (validate-log-type (type (string-utf8 50)))
  (if (or (is-eq type "amendment") (is-eq type "new-law") (is-eq type "repeal"))
      (ok true)
      (err ERR-INVALID-LOG-TYPE))
)

(define-private (validate-details (d (string-utf8 1000)))
  (if (<= (len d) u1000)
      (ok true)
      (err ERR-INVALID-DETAILS))
)

(define-private (validate-category (c (string-utf8 50)))
  (if (and (> (len c) u0) (<= (len c) u50))
      (ok true)
      (err ERR-INVALID-CATEGORY))
)

(define-private (validate-reference (r (string-utf8 100)))
  (if (<= (len r) u100)
      (ok true)
      (err ERR-INVALID-REFERENCE))
)

(define-private (validate-version (v uint))
  (if (> v u0)
      (ok true)
      (err ERR-INVALID-UPDATE-PARAM))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-logs-per-law (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-logs-per-law new-max)
    (ok true)
  )
)

(define-public (set-logging-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set logging-fee new-fee)
    (ok true)
  )
)

(define-public (log-update
  (law-id (string-utf8 100))
  (change-desc (string-utf8 500))
  (prev-hash (buff 32))
  (new-hash (buff 32))
  (log-type (string-utf8 50))
  (details (string-utf8 1000))
  (category (string-utf8 50))
  (reference (string-utf8 100))
  (version uint)
)
  (let (
        (current-seq (get-log-sequence law-id))
        (max-logs (var-get max-logs-per-law))
        (authority (var-get authority-contract))
      )
    (asserts! (< current-seq max-logs) (err ERR-MAX-LOGS-EXCEEDED))
    (try! (validate-law-id law-id))
    (try! (validate-proposer tx-sender))
    (try! (validate-change-desc change-desc))
    (try! (validate-hash prev-hash))
    (try! (validate-hash new-hash))
    (try! (validate-log-type log-type))
    (try! (validate-details details))
    (try! (validate-category category))
    (try! (validate-reference reference))
    (try! (validate-version version))
    (if (> current-seq u0)
        (let ((prev-log (unwrap! (get-log law-id (- current-seq u1)) (err ERR-LOG-NOT-FOUND))))
          (asserts! (is-eq (get new-hash prev-log) prev-hash) (err ERR-INVALID-PREV-HASH))
        )
        (ok true)
    )
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get logging-fee) tx-sender authority-recipient))
    )
    (map-set logs { law-id: law-id, sequence: current-seq }
      {
        timestamp: block-height,
        proposer: tx-sender,
        change-desc: change-desc,
        prev-hash: prev-hash,
        new-hash: new-hash,
        log-type: log-type,
        details: details,
        status: true,
        category: category,
        reference: reference,
        version: version
      }
    )
    (map-set log-sequences law-id (+ current-seq u1))
    (print { event: "log-created", law-id: law-id, sequence: current-seq })
    (ok current-seq)
  )
)

(define-public (update-log
  (law-id (string-utf8 100))
  (sequence uint)
  (update-desc (string-utf8 500))
)
  (let ((log (map-get? logs { law-id: law-id, sequence: sequence })))
    (match log
      l
        (begin
          (asserts! (is-eq (get proposer l) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-change-desc update-desc))
          (map-set logs { law-id: law-id, sequence: sequence }
            (merge l { change-desc: update-desc, timestamp: block-height })
          )
          (map-set log-updates { law-id: law-id, sequence: sequence }
            {
              update-timestamp: block-height,
              updater: tx-sender,
              update-desc: update-desc
            }
          )
          (print { event: "log-updated", law-id: law-id, sequence: sequence })
          (ok true)
        )
      (err ERR-LOG-NOT-FOUND)
    )
  )
)

(define-public (get-log-count (law-id (string-utf8 100)))
  (ok (get-log-sequence law-id))
)

(define-public (check-log-existence (law-id (string-utf8 100)) (sequence uint))
  (ok (is-log-registered law-id sequence))
)