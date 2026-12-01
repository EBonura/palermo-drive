# AMAT paid parking sources

Source review on 1 December 2026. Palermo City Council executive decision
227 of 10 July 2026 approved the plan. Order 1460 of 10 August 2026
established the six AMAT zones. The Palermo Traffic and Urban Mobility
Office issued orders 1461–1466. AMAT publishes the orders and both annexes.
[Comune plan notice](https://www.comune.palermo.it/novita/giunta-approvato-nuovo-piano-di-regolamentazione-sosta-tariffata/)
[AMAT order index and service notice](https://www.amat.pa.it/11-08-2026-sosta-tariffata-nuove-ordinanze-dettaglio-zone-confini-viari-nuovi-orari-e-semplificazione-abbonamenti/)

| Zone | Order and Annex 2 pages | Rows | Annex 2 paid | Article 1 paid | Article 1 non-tariffed |
| --- | --- | ---: | ---: | ---: | ---: |
| A | [1461, pp. 8–13](https://www.amat.pa.it/wp-content/uploads/2026/08/1461-Sosta-tariffata-Zona-A.pdf#page=8) | 159 | 3,935 | 3,935 | 2,272 |
| B | [1462, pp. 8–9](https://www.amat.pa.it/wp-content/uploads/2026/08/1462-Sosta-tariffata-Zona-B.pdf#page=8) | 44 | 1,469 | 1,469 | 795 |
| C | [1463, pp. 8–10](https://www.amat.pa.it/wp-content/uploads/2026/08/1463-Sosta-tariffata-Zona-C.pdf#page=8) | 66 | 2,072 | 2,072 | 1,296 |
| D | [1464, p. 8](https://www.amat.pa.it/wp-content/uploads/2026/08/1464-Sosta-tariffata-Zona-D.pdf#page=8) | 24 | 1,018 | 1,052 | 705 |
| E | [1465, p. 8](https://www.amat.pa.it/wp-content/uploads/2026/08/1465-Sosta-tariffata-Zona-E.pdf#page=8) | 7 | 359 | 359 | 251 |
| G | [1466, p. 8](https://www.amat.pa.it/wp-content/uploads/2026/08/1466-Sosta-tariffata-Zona-G.pdf#page=8) | 26 | 2,835 | 2,835 | 1,381 |
| **Total** | | **326** | **11,688** | **11,722** | **6,700** |

These are official acts whose text falls under Article 5 of Italian Law
633/1941. The repository records factual allocations. The ordinance PDFs
and their maps are upstream references. The baked road geometry derives
from OpenStreetMap and carries the project's ODbL attribution.
[Article 5](https://def.finanze.it/DocTribFrontend/getAttoNormativoDetail.do?ACTION=getArticolo&codiceOrdinamento=0000000000000050000000000000000000000000000000000000000000000000000000000000000000000000000000&id=%7B012E634A-9F52-4452-B7F7-980D83EDE0C6%7D)
[OpenStreetMap copyright](https://www.openstreetmap.org/copyright)

## Reproduce the inventory

- Download the six order PDFs from the table. Remove the `#page` fragment
  when saving a file. Extract the indicated pages with layout-preserving
  mode (`pdftotext -layout` or pypdf `extract_text(extraction_mode="layout")`).
  Count each printed row once and retain the page's data row order. Combine
  wrapped descriptions into their parent row. Blank side cells in the curb
  tables count as zero where the other side accounts for the complete quota.
- [`signage_amat_rows.json`](../../tools/signage_amat_rows.json) contains A,
  B, C and G. [`signage_coastal_rows.json`](../../tools/signage_coastal_rows.json)
  contains D and E. `id` encodes order, page and the one-based row number
  on that page. `sourceSegment` and `sourceDisposition` retain the printed
  location and layout. `officialCount` includes both sides, or the complete
  lot capacity when the order gives no kerb side quotas. `mapStreet`,
  `mapStart` and `mapEnd` resolve verified names in the baked OSM network
  independently of the source labels and stable allocation identities.
- Civic endpoints use the City of Palermo's georeferenced ANNCSU address
  file from its open data portal, published 16 March 2026 and updated
  14 April 2026, licensed CC BY 4.0 IT. Look up the matching
  `PROGRESSIVO_ACCESSO` in `startPointSource` or `endPointSource` and project
  `COORD_Y_COMUNE`, `COORD_X_COMUNE` with `tools/props.py::proj`. The
  coordinates are entrances. They constrain the street segment, and the
  baker still infers the individual stall polygons. Attribution to Comune
  di Palermo. [Address register](https://opendata.comune.palermo.it/opendata-dataset.php?dataset=1782)
  [Linked street register](https://opendata.comune.palermo.it/opendata-dataset.php?dataset=1781)

SHA-256 of the AMAT PDF downloads used to transcribe Annex 2:

```text
A bbdc7ed63c931ba59b7c915acdbd740c7a5cce141b1d5504328937da87ffee52
B 7610626bf3043250442da243e4c895c1a5eb3800aeeef6d30297ef7701697d0c
C b4212da0459754aa87e072957d31d3a45434f676ba033d41a4d049dac0906f67
D cc9d5b3fadc14f3a9f5f77826072b48656b74264cdbe357d3c395fb13a9a5c41
E 13d712f7d0edeb1d94c03aad7d06c41452ba6fb2fe5df5d181e0dbf317372f4d
G e6d14bb4b0e665de86995a2f0f2cd9da33eaad157581966d60ab549404997f6d
```

## Discrepancies and scope

- Zone C uses 2,072 as its documented quota. The Article 1 quota and the
  row sum agree. The sum of the six article quotas also reconciles with the
  published citywide plan. AMAT's summary table lists 1,815 for C, a
  difference of 257. This audit preserves the difference without allocating
  it as a separate group of stalls. [Order 1463, Art. 1](https://www.amat.pa.it/wp-content/uploads/2026/08/1463-Sosta-tariffata-Zona-C.pdf#page=4)
  [AMAT summary](https://www.amat.pa.it/zone-blu/)
- Zone D has 1,052 paid stalls under Article 1 and 1,018 in the complete
  Annex 2 row sum. Via Niobe's 34 stalls already contribute to the 1,018.
  The residual 34 have no supported street or lot allocation. The AMAT
  service summary also mentions Saline, whose capacity does not appear in
  this annex. [Order 1464, Art. 1](https://www.amat.pa.it/wp-content/uploads/2026/08/1464-Sosta-tariffata-Zona-D.pdf#page=4)
  [AMAT summary](https://www.amat.pa.it/zone-blu/)
- Via Dante is a zone boundary and has no separate paid allocation in
  Annex 2. The Piazza Stazione Lolli row of 12 is specific to the centre
  of the square in front of Teatro Dante. The quota columns assign 12
  right and zero left, whereas the description refers to perpendicular
  parking on both sides. The row stays in the inventory as unresolved.
  The two 11-stall Via Giuseppe Piazzi entries from Via Marconi to Via
  Segesta have the same endpoints and disagree on the side. Both are
  retained as printed and withheld from geometric inference.
  [Order 1463, pp. 8–9](https://www.amat.pa.it/wp-content/uploads/2026/08/1463-Sosta-tariffata-Zona-C.pdf#page=8)
- Order 2217 of 20 November 2026 defines free parallel parking on the
  right and paid diagonal parking on the left of the one-way stretch
  between civics 23 and 31 of Via Saverio Scrofani. The batch withholds
  paid inference on the right of that longer annex row because no separate
  remainder quota is specified. The amendment supplies no count of free
  spaces for the short segment. [Order 2217](https://www.comune.palermo.it/wp-content/uploads/2026/11/71756df7-a128-4698-9666-8730b6bf8209.pdf#page=2)
- The G order uses 10 July on its cover and 10 August on the later pages.
  The AMAT index and municipal rectification identify 10 August. The
  municipality's 2026 plan retains Zone F with Panormus 2000, outside the
  AMAT denominator. The city's older geocatalog includes the concession
  perimeter without current stall-level allocations.
  [Municipal rectification, agenda item 137](https://docs.comune.palermo.it/js/server/uploads/consiglio_sedute/_04112026143935.pdf#page=5)
  [Municipal map catalogue](https://geocatalog.comune.palermo.it/geonetwork/srv/api/records/2f33eda5-119f-442d-84bd-f00fa2fe77f4)
- Eight off-street lots account for 1,416 of the 11,688 annex stalls.
  Their aggregate capacity is documented. The curb generator leaves them
  pending exact lot-footprint and layout matching. Annex 2 supplies paid
  allocations. The Article 1 white/yellow totals do not identify their
  individual classes, positions or street quotas.
