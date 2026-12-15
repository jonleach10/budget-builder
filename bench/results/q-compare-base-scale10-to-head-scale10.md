# q-head-scale10-lat20 against q-base-scale10-lat20

- Before: q-base-scale10-lat20, scale 10, commit 11b5894396b274197bb85897058d918913420b26, 2026-12-15T19:39:27.621Z
- After: q-head-scale10-lat20, scale 10, commit 7edddbafc0e016f5cccdfecf0136be9e3d525490, 2026-12-15T19:48:49.700Z
- Delta is the change in the median; speed-up is the before median over the after median, so above 1x is better.

| Section | Name | Metric | Before median | After median | Delta | Speed-up | Before p95 | After p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| page | login (cold) | ttfbMs | 2.0 ms | 2.0 ms | 0.0% | 1.00x | 3.0 ms | 2.7 ms |
| page | login (cold) | dclMs | 17 ms | 16 ms | -5.9% | 1.06x | 17 ms | 17 ms |
| page | login (cold) | loadMs | 33 ms | 32 ms | -3.0% | 1.03x | 33 ms | 33 ms |
| page | login (cold) | readyMs | 39 ms | 38 ms | -2.6% | 1.03x | 40 ms | 39 ms |
| page | login (cold) | transferBytes | 345.8 KB | 305.3 KB | -11.7% | 1.13x | 345.8 KB | 305.3 KB |
| page | login (cold) | jsBytes | 215.2 KB | 214.7 KB | -0.2% | 1.00x | 215.2 KB | 214.7 KB |
| page | overview (cold) | ttfbMs | 414 ms | 163 ms | -60.6% | 2.54x | 416 ms | 165 ms |
| page | overview (cold) | dclMs | 439 ms | 181 ms | -58.8% | 2.43x | 447 ms | 183 ms |
| page | overview (cold) | loadMs | 468 ms | 205 ms | -56.2% | 2.28x | 477 ms | 206 ms |
| page | overview (cold) | readyMs | 446 ms | 187 ms | -58.1% | 2.39x | 454 ms | 188 ms |
| page | overview (cold) | transferBytes | 391.6 KB | 295.2 KB | -24.6% | 1.33x | 391.6 KB | 295.2 KB |
| page | overview (cold) | jsBytes | 251.2 KB | 191.3 KB | -23.9% | 1.31x | 251.2 KB | 191.3 KB |
| page | budget-us (cold) | ttfbMs | 196 ms | 151 ms | -23.0% | 1.30x | 199 ms | 153 ms |
| page | budget-us (cold) | dclMs | 220 ms | 170 ms | -22.7% | 1.29x | 223 ms | 172 ms |
| page | budget-us (cold) | loadMs | 248 ms | 195 ms | -21.4% | 1.27x | 252 ms | 197 ms |
| page | budget-us (cold) | readyMs | 226 ms | 176 ms | -22.1% | 1.28x | 230 ms | 179 ms |
| page | budget-us (cold) | transferBytes | 394.7 KB | 293.5 KB | -25.6% | 1.34x | 394.7 KB | 293.5 KB |
| page | budget-us (cold) | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| page | budget-germany (cold) | ttfbMs | 195 ms | 148 ms | -24.1% | 1.32x | 198 ms | 151 ms |
| page | budget-germany (cold) | dclMs | 219 ms | 168 ms | -23.3% | 1.30x | 223 ms | 171 ms |
| page | budget-germany (cold) | loadMs | 250 ms | 193 ms | -22.8% | 1.30x | 251 ms | 196 ms |
| page | budget-germany (cold) | readyMs | 227 ms | 174 ms | -23.3% | 1.30x | 230 ms | 177 ms |
| page | budget-germany (cold) | transferBytes | 393.3 KB | 293.2 KB | -25.5% | 1.34x | 393.3 KB | 293.2 KB |
| page | budget-germany (cold) | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| page | budget-combined (cold) | ttfbMs | 195 ms | 148 ms | -24.1% | 1.32x | 197 ms | 151 ms |
| page | budget-combined (cold) | dclMs | 221 ms | 170 ms | -23.1% | 1.30x | 223 ms | 171 ms |
| page | budget-combined (cold) | loadMs | 250 ms | 194 ms | -22.4% | 1.29x | 251 ms | 196 ms |
| page | budget-combined (cold) | readyMs | 228 ms | 176 ms | -22.8% | 1.30x | 229 ms | 178 ms |
| page | budget-combined (cold) | transferBytes | 394.2 KB | 293.0 KB | -25.7% | 1.35x | 394.2 KB | 293.0 KB |
| page | budget-combined (cold) | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| page | accounts-usd-card (cold) | ttfbMs | 364 ms | 153 ms | -58.0% | 2.38x | 370 ms | 156 ms |
| page | accounts-usd-card (cold) | dclMs | 393 ms | 172 ms | -56.2% | 2.28x | 401 ms | 176 ms |
| page | accounts-usd-card (cold) | loadMs | 426 ms | 200 ms | -53.1% | 2.13x | 435 ms | 205 ms |
| page | accounts-usd-card (cold) | readyMs | 403 ms | 181 ms | -55.1% | 2.23x | 412 ms | 185 ms |
| page | accounts-usd-card (cold) | transferBytes | 407.5 KB | 300.5 KB | -26.3% | 1.36x | 407.5 KB | 300.5 KB |
| page | accounts-usd-card (cold) | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| page | accounts-eur-girokonto (cold) | ttfbMs | 302 ms | 149 ms | -50.7% | 2.03x | 308 ms | 150 ms |
| page | accounts-eur-girokonto (cold) | dclMs | 331 ms | 169 ms | -48.9% | 1.96x | 339 ms | 170 ms |
| page | accounts-eur-girokonto (cold) | loadMs | 361 ms | 194 ms | -46.3% | 1.86x | 370 ms | 196 ms |
| page | accounts-eur-girokonto (cold) | readyMs | 338 ms | 175 ms | -48.2% | 1.93x | 347 ms | 177 ms |
| page | accounts-eur-girokonto (cold) | transferBytes | 396.4 KB | 289.3 KB | -27.0% | 1.37x | 396.4 KB | 289.3 KB |
| page | accounts-eur-girokonto (cold) | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| page | accounts-usd-card-all-months (cold) | ttfbMs | 361 ms | 158 ms | -56.2% | 2.28x | 365 ms | 160 ms |
| page | accounts-usd-card-all-months (cold) | dclMs | 390 ms | 177 ms | -54.6% | 2.20x | 397 ms | 179 ms |
| page | accounts-usd-card-all-months (cold) | loadMs | 423 ms | 205 ms | -51.5% | 2.06x | 432 ms | 208 ms |
| page | accounts-usd-card-all-months (cold) | readyMs | 400 ms | 186 ms | -53.5% | 2.15x | 408 ms | 188 ms |
| page | accounts-usd-card-all-months (cold) | transferBytes | 408.5 KB | 301.4 KB | -26.2% | 1.36x | 408.5 KB | 301.4 KB |
| page | accounts-usd-card-all-months (cold) | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| page | transactions (cold) | ttfbMs | 203 ms | 157 ms | -22.7% | 1.29x | 206 ms | 160 ms |
| page | transactions (cold) | dclMs | 228 ms | 204 ms | -10.5% | 1.12x | 250 ms | 208 ms |
| page | transactions (cold) | loadMs | 277 ms | 232 ms | -16.2% | 1.19x | 286 ms | 236 ms |
| page | transactions (cold) | readyMs | 251 ms | 203 ms | -19.1% | 1.24x | 255 ms | 205 ms |
| page | transactions (cold) | transferBytes | 416.4 KB | 309.7 KB | -25.6% | 1.34x | 416.4 KB | 309.8 KB |
| page | transactions (cold) | jsBytes | 257.3 KB | 191.5 KB | -25.6% | 1.34x | 257.3 KB | 191.5 KB |
| page | transactions-last-month (cold) | ttfbMs | 213 ms | 162 ms | -23.9% | 1.31x | 220 ms | 165 ms |
| page | transactions-last-month (cold) | dclMs | 285 ms | 229 ms | -19.6% | 1.24x | 290 ms | 231 ms |
| page | transactions-last-month (cold) | loadMs | 312 ms | 258 ms | -17.3% | 1.21x | 318 ms | 260 ms |
| page | transactions-last-month (cold) | readyMs | 274 ms | 220 ms | -19.7% | 1.25x | 279 ms | 222 ms |
| page | transactions-last-month (cold) | transferBytes | 428.8 KB | 322.6 KB | -24.8% | 1.33x | 428.8 KB | 322.6 KB |
| page | transactions-last-month (cold) | jsBytes | 257.3 KB | 191.5 KB | -25.6% | 1.34x | 257.3 KB | 191.5 KB |
| page | review (cold) | ttfbMs | 523 ms | 213 ms | -59.3% | 2.46x | 532 ms | 218 ms |
| page | review (cold) | dclMs | 605 ms | 305 ms | -49.6% | 1.98x | 615 ms | 312 ms |
| page | review (cold) | loadMs | 636 ms | 338 ms | -46.9% | 1.88x | 649 ms | 342 ms |
| page | review (cold) | readyMs | 587 ms | 289 ms | -50.8% | 2.03x | 597 ms | 296 ms |
| page | review (cold) | transferBytes | 566.1 KB | 505.2 KB | -10.8% | 1.12x | 566.1 KB | 505.2 KB |
| page | review (cold) | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| page | review-no-merchant (cold) | ttfbMs | 498 ms | 198 ms | -60.2% | 2.52x | 502 ms | 205 ms |
| page | review-no-merchant (cold) | dclMs | 518 ms | 224 ms | -56.8% | 2.31x | 522 ms | 230 ms |
| page | review-no-merchant (cold) | loadMs | 555 ms | 259 ms | -53.3% | 2.14x | 560 ms | 263 ms |
| page | review-no-merchant (cold) | readyMs | 533 ms | 246 ms | -53.8% | 2.17x | 537 ms | 258 ms |
| page | review-no-merchant (cold) | transferBytes | 405.8 KB | 489.5 KB | +20.6% | 0.83x | 405.8 KB | 489.5 KB |
| page | review-no-merchant (cold) | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| page | review-transfers (cold) | ttfbMs | 499 ms | 197 ms | -60.5% | 2.53x | 503 ms | 200 ms |
| page | review-transfers (cold) | dclMs | 520 ms | 223 ms | -57.1% | 2.33x | 525 ms | 227 ms |
| page | review-transfers (cold) | loadMs | 555 ms | 255 ms | -54.1% | 2.18x | 560 ms | 259 ms |
| page | review-transfers (cold) | readyMs | 532 ms | 236 ms | -55.6% | 2.25x | 537 ms | 240 ms |
| page | review-transfers (cold) | transferBytes | 407.9 KB | 489.9 KB | +20.1% | 0.83x | 407.9 KB | 489.9 KB |
| page | review-transfers (cold) | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| page | review-duplicates (cold) | ttfbMs | 494 ms | 196 ms | -60.3% | 2.52x | 500 ms | 200 ms |
| page | review-duplicates (cold) | dclMs | 514 ms | 222 ms | -56.8% | 2.32x | 521 ms | 226 ms |
| page | review-duplicates (cold) | loadMs | 541 ms | 249 ms | -54.0% | 2.17x | 549 ms | 253 ms |
| page | review-duplicates (cold) | readyMs | 521 ms | 230 ms | -55.9% | 2.27x | 528 ms | 250 ms |
| page | review-duplicates (cold) | transferBytes | 404.3 KB | 488.4 KB | +20.8% | 0.83x | 404.3 KB | 488.4 KB |
| page | review-duplicates (cold) | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| page | import (cold) | ttfbMs | 145 ms | 144 ms | -0.7% | 1.01x | 146 ms | 146 ms |
| page | import (cold) | dclMs | 167 ms | 166 ms | -0.6% | 1.01x | 169 ms | 167 ms |
| page | import (cold) | loadMs | 192 ms | 189 ms | -1.6% | 1.02x | 194 ms | 190 ms |
| page | import (cold) | readyMs | 172 ms | 171 ms | -0.6% | 1.01x | 174 ms | 172 ms |
| page | import (cold) | transferBytes | 387.9 KB | 280.1 KB | -27.8% | 1.39x | 387.9 KB | 280.1 KB |
| page | import (cold) | jsBytes | 251.9 KB | 184.6 KB | -26.7% | 1.36x | 251.9 KB | 184.6 KB |
| page | rules (cold) | ttfbMs | 147 ms | 148 ms | +0.7% | 0.99x | 149 ms | 149 ms |
| page | rules (cold) | dclMs | 170 ms | 169 ms | -0.6% | 1.01x | 171 ms | 171 ms |
| page | rules (cold) | loadMs | 198 ms | 198 ms | 0.0% | 1.00x | 200 ms | 200 ms |
| page | rules (cold) | readyMs | 177 ms | 180 ms | +1.7% | 0.98x | 179 ms | 180 ms |
| page | rules (cold) | transferBytes | 397.6 KB | 328.9 KB | -17.3% | 1.21x | 397.7 KB | 329.0 KB |
| page | rules (cold) | jsBytes | 258.3 KB | 190.7 KB | -26.2% | 1.35x | 258.3 KB | 190.7 KB |
| page | settings (cold) | ttfbMs | 146 ms | 147 ms | +0.7% | 0.99x | 148 ms | 149 ms |
| page | settings (cold) | dclMs | 167 ms | 167 ms | 0.0% | 1.00x | 170 ms | 169 ms |
| page | settings (cold) | loadMs | 194 ms | 192 ms | -1.0% | 1.01x | 199 ms | 194 ms |
| page | settings (cold) | readyMs | 173 ms | 173 ms | 0.0% | 1.00x | 177 ms | 176 ms |
| page | settings (cold) | transferBytes | 392.2 KB | 285.1 KB | -27.3% | 1.38x | 392.2 KB | 285.1 KB |
| page | settings (cold) | jsBytes | 253.8 KB | 187.2 KB | -26.2% | 1.36x | 253.8 KB | 187.2 KB |
| page | login (warm) | ttfbMs | 1.0 ms | 1.0 ms | 0.0% | 1.00x | 1.0 ms | 1.0 ms |
| page | login (warm) | dclMs | 5.0 ms | 5.0 ms | 0.0% | 1.00x | 5.7 ms | 5.0 ms |
| page | login (warm) | loadMs | 8.0 ms | 8.0 ms | 0.0% | 1.00x | 9.0 ms | 8.0 ms |
| page | login (warm) | readyMs | 11 ms | 8.0 ms | -27.3% | 1.38x | 16 ms | 15 ms |
| page | login (warm) | transferBytes | 117.4 KB | 77.1 KB | -34.4% | 1.52x | 117.4 KB | 77.1 KB |
| page | login (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | overview (warm) | ttfbMs | 412 ms | 164 ms | -60.2% | 2.51x | 423 ms | 165 ms |
| page | overview (warm) | dclMs | 428 ms | 172 ms | -59.8% | 2.49x | 442 ms | 176 ms |
| page | overview (warm) | loadMs | 441 ms | 181 ms | -59.0% | 2.44x | 453 ms | 183 ms |
| page | overview (warm) | readyMs | 439 ms | 179 ms | -59.2% | 2.45x | 447 ms | 181 ms |
| page | overview (warm) | transferBytes | 127.4 KB | 90.5 KB | -29.0% | 1.41x | 141.2 KB | 100.3 KB |
| page | overview (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-us (warm) | ttfbMs | 193 ms | 151 ms | -21.8% | 1.28x | 196 ms | 152 ms |
| page | budget-us (warm) | dclMs | 204 ms | 160 ms | -21.6% | 1.27x | 213 ms | 162 ms |
| page | budget-us (warm) | loadMs | 216 ms | 170 ms | -21.3% | 1.27x | 222 ms | 172 ms |
| page | budget-us (warm) | readyMs | 213 ms | 168 ms | -21.1% | 1.27x | 219 ms | 171 ms |
| page | budget-us (warm) | transferBytes | 126.9 KB | 88.9 KB | -30.0% | 1.43x | 136.5 KB | 102.9 KB |
| page | budget-us (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-germany (warm) | ttfbMs | 194 ms | 151 ms | -22.2% | 1.28x | 196 ms | 153 ms |
| page | budget-germany (warm) | dclMs | 206 ms | 161 ms | -21.8% | 1.28x | 208 ms | 162 ms |
| page | budget-germany (warm) | loadMs | 219 ms | 172 ms | -21.5% | 1.27x | 221 ms | 173 ms |
| page | budget-germany (warm) | readyMs | 217 ms | 170 ms | -21.7% | 1.28x | 219 ms | 172 ms |
| page | budget-germany (warm) | transferBytes | 125.5 KB | 88.6 KB | -29.4% | 1.42x | 135.2 KB | 102.6 KB |
| page | budget-germany (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-combined (warm) | ttfbMs | 196 ms | 152 ms | -22.4% | 1.29x | 198 ms | 153 ms |
| page | budget-combined (warm) | dclMs | 208 ms | 161 ms | -22.6% | 1.29x | 211 ms | 163 ms |
| page | budget-combined (warm) | loadMs | 221 ms | 171 ms | -22.6% | 1.29x | 224 ms | 173 ms |
| page | budget-combined (warm) | readyMs | 219 ms | 170 ms | -22.4% | 1.29x | 222 ms | 171 ms |
| page | budget-combined (warm) | transferBytes | 126.4 KB | 88.4 KB | -30.1% | 1.43x | 140.2 KB | 102.4 KB |
| page | budget-combined (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-usd-card (warm) | ttfbMs | 358 ms | 154 ms | -57.0% | 2.32x | 362 ms | 155 ms |
| page | accounts-usd-card (warm) | dclMs | 372 ms | 162 ms | -56.5% | 2.30x | 388 ms | 163 ms |
| page | accounts-usd-card (warm) | loadMs | 393 ms | 177 ms | -55.0% | 2.22x | 400 ms | 178 ms |
| page | accounts-usd-card (warm) | readyMs | 390 ms | 175 ms | -55.1% | 2.23x | 393 ms | 176 ms |
| page | accounts-usd-card (warm) | transferBytes | 140.0 KB | 99.0 KB | -29.3% | 1.41x | 153.7 KB | 99.0 KB |
| page | accounts-usd-card (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-eur-girokonto (warm) | ttfbMs | 306 ms | 150 ms | -51.0% | 2.04x | 308 ms | 153 ms |
| page | accounts-eur-girokonto (warm) | dclMs | 319 ms | 160 ms | -49.8% | 1.99x | 322 ms | 162 ms |
| page | accounts-eur-girokonto (warm) | loadMs | 336 ms | 171 ms | -49.1% | 1.96x | 338 ms | 173 ms |
| page | accounts-eur-girokonto (warm) | readyMs | 334 ms | 170 ms | -49.1% | 1.96x | 336 ms | 172 ms |
| page | accounts-eur-girokonto (warm) | transferBytes | 128.8 KB | 87.9 KB | -31.8% | 1.47x | 142.6 KB | 101.9 KB |
| page | accounts-eur-girokonto (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-usd-card-all-months (warm) | ttfbMs | 367 ms | 159 ms | -56.7% | 2.31x | 372 ms | 161 ms |
| page | accounts-usd-card-all-months (warm) | dclMs | 379 ms | 167 ms | -55.9% | 2.27x | 388 ms | 175 ms |
| page | accounts-usd-card-all-months (warm) | loadMs | 399 ms | 182 ms | -54.4% | 2.19x | 406 ms | 185 ms |
| page | accounts-usd-card-all-months (warm) | readyMs | 396 ms | 179 ms | -54.8% | 2.21x | 404 ms | 183 ms |
| page | accounts-usd-card-all-months (warm) | transferBytes | 140.9 KB | 99.9 KB | -29.1% | 1.41x | 150.5 KB | 113.9 KB |
| page | accounts-usd-card-all-months (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | transactions (warm) | ttfbMs | 205 ms | 156 ms | -23.9% | 1.31x | 207 ms | 157 ms |
| page | transactions (warm) | dclMs | 223 ms | 171 ms | -23.3% | 1.30x | 243 ms | 194 ms |
| page | transactions (warm) | loadMs | 259 ms | 207 ms | -20.1% | 1.25x | 265 ms | 209 ms |
| page | transactions (warm) | readyMs | 253 ms | 202 ms | -20.2% | 1.25x | 257 ms | 204 ms |
| page | transactions (warm) | transferBytes | 146.1 KB | 104.9 KB | -28.2% | 1.39x | 155.7 KB | 118.9 KB |
| page | transactions (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | transactions-last-month (warm) | ttfbMs | 206 ms | 160 ms | -22.3% | 1.29x | 210 ms | 162 ms |
| page | transactions-last-month (warm) | dclMs | 227 ms | 179 ms | -21.1% | 1.27x | 231 ms | 181 ms |
| page | transactions-last-month (warm) | loadMs | 277 ms | 227 ms | -18.1% | 1.22x | 281 ms | 230 ms |
| page | transactions-last-month (warm) | readyMs | 272 ms | 222 ms | -18.4% | 1.23x | 276 ms | 225 ms |
| page | transactions-last-month (warm) | transferBytes | 158.5 KB | 117.7 KB | -25.7% | 1.35x | 158.5 KB | 117.7 KB |
| page | transactions-last-month (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review (warm) | ttfbMs | 513 ms | 206 ms | -59.8% | 2.49x | 520 ms | 214 ms |
| page | review (warm) | dclMs | 538 ms | 227 ms | -57.8% | 2.37x | 575 ms | 265 ms |
| page | review (warm) | loadMs | 591 ms | 283 ms | -52.1% | 2.09x | 601 ms | 300 ms |
| page | review (warm) | readyMs | 583 ms | 276 ms | -52.7% | 2.11x | 591 ms | 280 ms |
| page | review (warm) | transferBytes | 288.8 KB | 252.7 KB | -12.5% | 1.14x | 302.6 KB | 290.4 KB |
| page | review (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-no-merchant (warm) | ttfbMs | 492 ms | 200 ms | -59.3% | 2.46x | 501 ms | 331 ms |
| page | review-no-merchant (warm) | dclMs | 506 ms | 226 ms | -55.3% | 2.24x | 519 ms | 359 ms |
| page | review-no-merchant (warm) | loadMs | 522 ms | 240 ms | -54.0% | 2.17x | 534 ms | 373 ms |
| page | review-no-merchant (warm) | readyMs | 521 ms | 227 ms | -56.4% | 2.30x | 530 ms | 357 ms |
| page | review-no-merchant (warm) | transferBytes | 128.5 KB | 237.0 KB | +84.4% | 0.54x | 142.3 KB | 290.8 KB |
| page | review-no-merchant (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-transfers (warm) | ttfbMs | 495 ms | 197 ms | -60.2% | 2.51x | 500 ms | 206 ms |
| page | review-transfers (warm) | dclMs | 506 ms | 216 ms | -57.3% | 2.34x | 508 ms | 229 ms |
| page | review-transfers (warm) | loadMs | 521 ms | 232 ms | -55.5% | 2.25x | 526 ms | 240 ms |
| page | review-transfers (warm) | readyMs | 520 ms | 219 ms | -57.9% | 2.37x | 525 ms | 232 ms |
| page | review-transfers (warm) | transferBytes | 130.6 KB | 237.3 KB | +81.7% | 0.55x | 144.4 KB | 275.0 KB |
| page | review-transfers (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-duplicates (warm) | ttfbMs | 494 ms | 196 ms | -60.3% | 2.52x | 498 ms | 202 ms |
| page | review-duplicates (warm) | dclMs | 501 ms | 214 ms | -57.3% | 2.34x | 509 ms | 219 ms |
| page | review-duplicates (warm) | loadMs | 512 ms | 222 ms | -56.6% | 2.31x | 519 ms | 226 ms |
| page | review-duplicates (warm) | readyMs | 510 ms | 211 ms | -58.6% | 2.42x | 517 ms | 218 ms |
| page | review-duplicates (warm) | transferBytes | 126.9 KB | 235.8 KB | +85.8% | 0.54x | 140.7 KB | 273.6 KB |
| page | review-duplicates (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | import (warm) | ttfbMs | 141 ms | 146 ms | +3.5% | 0.97x | 146 ms | 148 ms |
| page | import (warm) | dclMs | 151 ms | 155 ms | +2.6% | 0.97x | 158 ms | 160 ms |
| page | import (warm) | loadMs | 159 ms | 165 ms | +3.8% | 0.96x | 167 ms | 168 ms |
| page | import (warm) | readyMs | 158 ms | 162 ms | +2.5% | 0.98x | 166 ms | 166 ms |
| page | import (warm) | transferBytes | 123.1 KB | 82.2 KB | -33.2% | 1.50x | 136.9 KB | 92.0 KB |
| page | import (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | rules (warm) | ttfbMs | 144 ms | 148 ms | +2.8% | 0.97x | 146 ms | 149 ms |
| page | rules (warm) | dclMs | 154 ms | 158 ms | +2.6% | 0.97x | 156 ms | 161 ms |
| page | rules (warm) | loadMs | 166 ms | 171 ms | +3.0% | 0.97x | 168 ms | 174 ms |
| page | rules (warm) | readyMs | 164 ms | 169 ms | +3.0% | 0.97x | 166 ms | 172 ms |
| page | rules (warm) | transferBytes | 126.5 KB | 85.1 KB | -32.7% | 1.49x | 140.2 KB | 138.9 KB |
| page | rules (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | settings (warm) | ttfbMs | 145 ms | 147 ms | +1.4% | 0.99x | 147 ms | 148 ms |
| page | settings (warm) | dclMs | 154 ms | 157 ms | +1.9% | 0.98x | 162 ms | 158 ms |
| page | settings (warm) | loadMs | 165 ms | 169 ms | +2.4% | 0.98x | 170 ms | 170 ms |
| page | settings (warm) | readyMs | 163 ms | 167 ms | +2.5% | 0.98x | 168 ms | 169 ms |
| page | settings (warm) | transferBytes | 125.4 KB | 84.5 KB | -32.6% | 1.48x | 139.2 KB | 94.3 KB |
| page | settings (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| first-hit | login | ttfbMs | 6.0 ms | 6.0 ms | 0.0% | 1.00x | 6.0 ms | 6.0 ms |
| first-hit | login | dclMs | 28 ms | 26 ms | -7.1% | 1.08x | 28 ms | 26 ms |
| first-hit | login | loadMs | 47 ms | 45 ms | -4.3% | 1.04x | 47 ms | 45 ms |
| first-hit | login | readyMs | 106 ms | 104 ms | -1.9% | 1.02x | 106 ms | 104 ms |
| first-hit | login | transferBytes | 345.8 KB | 305.3 KB | -11.7% | 1.13x | 345.8 KB | 305.3 KB |
| first-hit | login | jsBytes | 215.2 KB | 214.7 KB | -0.2% | 1.00x | 215.2 KB | 214.7 KB |
| first-hit | overview | ttfbMs | 424 ms | 170 ms | -59.9% | 2.49x | 424 ms | 170 ms |
| first-hit | overview | dclMs | 460 ms | 192 ms | -58.3% | 2.40x | 460 ms | 192 ms |
| first-hit | overview | loadMs | 488 ms | 215 ms | -55.9% | 2.27x | 488 ms | 215 ms |
| first-hit | overview | readyMs | 467 ms | 197 ms | -57.8% | 2.37x | 467 ms | 197 ms |
| first-hit | overview | transferBytes | 391.6 KB | 295.2 KB | -24.6% | 1.33x | 391.6 KB | 295.2 KB |
| first-hit | overview | jsBytes | 251.2 KB | 191.3 KB | -23.9% | 1.31x | 251.2 KB | 191.3 KB |
| first-hit | budget-us | ttfbMs | 204 ms | 161 ms | -21.1% | 1.27x | 204 ms | 161 ms |
| first-hit | budget-us | dclMs | 227 ms | 180 ms | -20.7% | 1.26x | 227 ms | 180 ms |
| first-hit | budget-us | loadMs | 255 ms | 204 ms | -20.0% | 1.25x | 255 ms | 204 ms |
| first-hit | budget-us | readyMs | 234 ms | 186 ms | -20.5% | 1.26x | 234 ms | 186 ms |
| first-hit | budget-us | transferBytes | 394.7 KB | 293.5 KB | -25.6% | 1.34x | 394.7 KB | 293.5 KB |
| first-hit | budget-us | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| first-hit | budget-germany | ttfbMs | 197 ms | 152 ms | -22.8% | 1.30x | 197 ms | 152 ms |
| first-hit | budget-germany | dclMs | 220 ms | 171 ms | -22.3% | 1.29x | 220 ms | 171 ms |
| first-hit | budget-germany | loadMs | 250 ms | 195 ms | -22.0% | 1.28x | 250 ms | 195 ms |
| first-hit | budget-germany | readyMs | 228 ms | 177 ms | -22.4% | 1.29x | 228 ms | 177 ms |
| first-hit | budget-germany | transferBytes | 393.3 KB | 293.2 KB | -25.5% | 1.34x | 393.3 KB | 293.2 KB |
| first-hit | budget-germany | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| first-hit | budget-combined | ttfbMs | 195 ms | 154 ms | -21.0% | 1.27x | 195 ms | 154 ms |
| first-hit | budget-combined | dclMs | 216 ms | 173 ms | -19.9% | 1.25x | 216 ms | 173 ms |
| first-hit | budget-combined | loadMs | 243 ms | 198 ms | -18.5% | 1.23x | 243 ms | 198 ms |
| first-hit | budget-combined | readyMs | 223 ms | 179 ms | -19.7% | 1.25x | 223 ms | 179 ms |
| first-hit | budget-combined | transferBytes | 394.2 KB | 292.9 KB | -25.7% | 1.35x | 394.2 KB | 292.9 KB |
| first-hit | budget-combined | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| first-hit | accounts-usd-card | ttfbMs | 381 ms | 164 ms | -57.0% | 2.32x | 381 ms | 164 ms |
| first-hit | accounts-usd-card | dclMs | 407 ms | 183 ms | -55.0% | 2.22x | 407 ms | 183 ms |
| first-hit | accounts-usd-card | loadMs | 440 ms | 211 ms | -52.0% | 2.09x | 440 ms | 211 ms |
| first-hit | accounts-usd-card | readyMs | 417 ms | 192 ms | -54.0% | 2.17x | 417 ms | 192 ms |
| first-hit | accounts-usd-card | transferBytes | 407.5 KB | 300.4 KB | -26.3% | 1.36x | 407.5 KB | 300.4 KB |
| first-hit | accounts-usd-card | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| first-hit | accounts-eur-girokonto | ttfbMs | 310 ms | 154 ms | -50.3% | 2.01x | 310 ms | 154 ms |
| first-hit | accounts-eur-girokonto | dclMs | 339 ms | 171 ms | -49.6% | 1.98x | 339 ms | 171 ms |
| first-hit | accounts-eur-girokonto | loadMs | 369 ms | 194 ms | -47.4% | 1.90x | 369 ms | 194 ms |
| first-hit | accounts-eur-girokonto | readyMs | 346 ms | 177 ms | -48.8% | 1.95x | 346 ms | 177 ms |
| first-hit | accounts-eur-girokonto | transferBytes | 396.4 KB | 289.3 KB | -27.0% | 1.37x | 396.4 KB | 289.3 KB |
| first-hit | accounts-eur-girokonto | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| first-hit | accounts-usd-card-all-months | ttfbMs | 347 ms | 164 ms | -52.7% | 2.12x | 347 ms | 164 ms |
| first-hit | accounts-usd-card-all-months | dclMs | 369 ms | 183 ms | -50.4% | 2.02x | 369 ms | 183 ms |
| first-hit | accounts-usd-card-all-months | loadMs | 400 ms | 211 ms | -47.3% | 1.90x | 400 ms | 211 ms |
| first-hit | accounts-usd-card-all-months | readyMs | 378 ms | 192 ms | -49.2% | 1.97x | 378 ms | 192 ms |
| first-hit | accounts-usd-card-all-months | transferBytes | 408.5 KB | 301.4 KB | -26.2% | 1.36x | 408.5 KB | 301.4 KB |
| first-hit | accounts-usd-card-all-months | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| first-hit | transactions | ttfbMs | 217 ms | 166 ms | -23.5% | 1.31x | 217 ms | 166 ms |
| first-hit | transactions | dclMs | 241 ms | 214 ms | -11.2% | 1.13x | 241 ms | 214 ms |
| first-hit | transactions | loadMs | 292 ms | 241 ms | -17.5% | 1.21x | 292 ms | 241 ms |
| first-hit | transactions | readyMs | 264 ms | 211 ms | -20.1% | 1.25x | 264 ms | 211 ms |
| first-hit | transactions | transferBytes | 416.4 KB | 309.7 KB | -25.6% | 1.34x | 416.4 KB | 309.7 KB |
| first-hit | transactions | jsBytes | 257.3 KB | 191.5 KB | -25.6% | 1.34x | 257.3 KB | 191.5 KB |
| first-hit | transactions-last-month | ttfbMs | 227 ms | 165 ms | -27.3% | 1.38x | 227 ms | 165 ms |
| first-hit | transactions-last-month | dclMs | 295 ms | 231 ms | -21.7% | 1.28x | 295 ms | 231 ms |
| first-hit | transactions-last-month | loadMs | 323 ms | 260 ms | -19.5% | 1.24x | 323 ms | 260 ms |
| first-hit | transactions-last-month | readyMs | 283 ms | 222 ms | -21.6% | 1.27x | 283 ms | 222 ms |
| first-hit | transactions-last-month | transferBytes | 428.8 KB | 322.5 KB | -24.8% | 1.33x | 428.8 KB | 322.5 KB |
| first-hit | transactions-last-month | jsBytes | 257.3 KB | 191.5 KB | -25.6% | 1.34x | 257.3 KB | 191.5 KB |
| first-hit | review | ttfbMs | 547 ms | 224 ms | -59.0% | 2.44x | 547 ms | 224 ms |
| first-hit | review | dclMs | 629 ms | 318 ms | -49.4% | 1.98x | 629 ms | 318 ms |
| first-hit | review | loadMs | 658 ms | 350 ms | -46.8% | 1.88x | 658 ms | 350 ms |
| first-hit | review | readyMs | 611 ms | 302 ms | -50.6% | 2.02x | 611 ms | 302 ms |
| first-hit | review | transferBytes | 566.1 KB | 505.2 KB | -10.8% | 1.12x | 566.1 KB | 505.2 KB |
| first-hit | review | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| first-hit | review-no-merchant | ttfbMs | 505 ms | 205 ms | -59.4% | 2.46x | 505 ms | 205 ms |
| first-hit | review-no-merchant | dclMs | 525 ms | 233 ms | -55.6% | 2.25x | 525 ms | 233 ms |
| first-hit | review-no-merchant | loadMs | 563 ms | 279 ms | -50.4% | 2.02x | 563 ms | 279 ms |
| first-hit | review-no-merchant | readyMs | 540 ms | 248 ms | -54.1% | 2.18x | 540 ms | 248 ms |
| first-hit | review-no-merchant | transferBytes | 405.8 KB | 489.5 KB | +20.6% | 0.83x | 405.8 KB | 489.5 KB |
| first-hit | review-no-merchant | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| first-hit | review-transfers | ttfbMs | 508 ms | 198 ms | -61.0% | 2.57x | 508 ms | 198 ms |
| first-hit | review-transfers | dclMs | 528 ms | 223 ms | -57.8% | 2.37x | 528 ms | 223 ms |
| first-hit | review-transfers | loadMs | 564 ms | 255 ms | -54.8% | 2.21x | 564 ms | 255 ms |
| first-hit | review-transfers | readyMs | 541 ms | 236 ms | -56.4% | 2.29x | 541 ms | 236 ms |
| first-hit | review-transfers | transferBytes | 407.9 KB | 489.9 KB | +20.1% | 0.83x | 407.9 KB | 489.9 KB |
| first-hit | review-transfers | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| first-hit | review-duplicates | ttfbMs | 501 ms | 198 ms | -60.5% | 2.53x | 501 ms | 198 ms |
| first-hit | review-duplicates | dclMs | 520 ms | 224 ms | -56.9% | 2.32x | 520 ms | 224 ms |
| first-hit | review-duplicates | loadMs | 548 ms | 251 ms | -54.2% | 2.18x | 548 ms | 251 ms |
| first-hit | review-duplicates | readyMs | 527 ms | 231 ms | -56.2% | 2.28x | 527 ms | 231 ms |
| first-hit | review-duplicates | transferBytes | 404.3 KB | 488.4 KB | +20.8% | 0.83x | 404.3 KB | 488.4 KB |
| first-hit | review-duplicates | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| first-hit | import | ttfbMs | 147 ms | 147 ms | 0.0% | 1.00x | 147 ms | 147 ms |
| first-hit | import | dclMs | 170 ms | 168 ms | -1.2% | 1.01x | 170 ms | 168 ms |
| first-hit | import | loadMs | 195 ms | 192 ms | -1.5% | 1.02x | 195 ms | 192 ms |
| first-hit | import | readyMs | 175 ms | 173 ms | -1.1% | 1.01x | 175 ms | 173 ms |
| first-hit | import | transferBytes | 387.9 KB | 280.1 KB | -27.8% | 1.39x | 387.9 KB | 280.1 KB |
| first-hit | import | jsBytes | 251.9 KB | 184.6 KB | -26.7% | 1.36x | 251.9 KB | 184.6 KB |
| first-hit | rules | ttfbMs | 151 ms | 147 ms | -2.6% | 1.03x | 151 ms | 147 ms |
| first-hit | rules | dclMs | 172 ms | 167 ms | -2.9% | 1.03x | 172 ms | 167 ms |
| first-hit | rules | loadMs | 201 ms | 196 ms | -2.5% | 1.03x | 201 ms | 196 ms |
| first-hit | rules | readyMs | 180 ms | 178 ms | -1.1% | 1.01x | 180 ms | 178 ms |
| first-hit | rules | transferBytes | 397.6 KB | 329.0 KB | -17.2% | 1.21x | 397.6 KB | 329.0 KB |
| first-hit | rules | jsBytes | 258.3 KB | 190.7 KB | -26.2% | 1.35x | 258.3 KB | 190.7 KB |
| first-hit | settings | ttfbMs | 149 ms | 149 ms | 0.0% | 1.00x | 149 ms | 149 ms |
| first-hit | settings | dclMs | 171 ms | 168 ms | -1.8% | 1.02x | 171 ms | 168 ms |
| first-hit | settings | loadMs | 199 ms | 192 ms | -3.5% | 1.04x | 199 ms | 192 ms |
| first-hit | settings | readyMs | 178 ms | 174 ms | -2.2% | 1.02x | 178 ms | 174 ms |
| first-hit | settings | transferBytes | 392.2 KB | 285.1 KB | -27.3% | 1.38x | 392.2 KB | 285.1 KB |
| first-hit | settings | jsBytes | 253.8 KB | 187.2 KB | -26.2% | 1.36x | 253.8 KB | 187.2 KB |
| nav | overview → budget | readyMs | 207 ms | 165 ms | -20.3% | 1.25x | 212 ms | 167 ms |
| nav | budget → overview | readyMs | 424 ms | 8.0 ms | -98.1% | 53.00x | 425 ms | 17 ms |
| nav | overview → accounts | readyMs | 387 ms | 168 ms | -56.6% | 2.30x | 395 ms | 175 ms |
| nav | accounts → overview | readyMs | 415 ms | 15 ms | -96.4% | 27.67x | 417 ms | 17 ms |
| nav | overview → transactions | readyMs | 264 ms | 192 ms | -27.3% | 1.38x | 266 ms | 192 ms |
| nav | transactions → overview | readyMs | 431 ms | 6.0 ms | -98.6% | 71.83x | 435 ms | 6.0 ms |
| nav | overview → review | readyMs | 591 ms | 288 ms | -51.3% | 2.05x | 603 ms | 294 ms |
| nav | review → overview | readyMs | 421 ms | 17 ms | -96.0% | 24.76x | 422 ms | 18 ms |
| nav | overview → import | readyMs | 159 ms | 160 ms | +0.6% | 0.99x | 170 ms | 161 ms |
| nav | import → overview | readyMs | 440 ms | 10 ms | -97.7% | 44.00x | 454 ms | 10 ms |
| nav | overview → rules | readyMs | 172 ms | 161 ms | -6.4% | 1.07x | 172 ms | 175 ms |
| nav | rules → overview | readyMs | 453 ms | 8.0 ms | -98.2% | 56.63x | 454 ms | 8.0 ms |
| nav | overview → settings | readyMs | 222 ms | 161 ms | -27.5% | 1.38x | 225 ms | 162 ms |
| nav | settings → budget | readyMs | 219 ms | 7.0 ms | -96.8% | 31.29x | 219 ms | 8.8 ms |
| nav | budget → accounts | readyMs | 395 ms | 164 ms | -58.5% | 2.41x | 404 ms | 165 ms |
| nav | accounts → budget | readyMs | 213 ms | 6.0 ms | -97.2% | 35.50x | 217 ms | 6.0 ms |
| nav | budget → transactions | readyMs | 262 ms | 26 ms | -90.1% | 10.08x | 264 ms | 26 ms |
| nav | transactions → budget | readyMs | 210 ms | 6.0 ms | -97.1% | 35.00x | 212 ms | 16 ms |
| nav | budget → review | readyMs | 582 ms | 42 ms | -92.8% | 13.86x | 600 ms | 43 ms |
| nav | review → budget | readyMs | 206 ms | 17 ms | -91.7% | 12.12x | 207 ms | 18 ms |
| nav | budget → import | readyMs | 153 ms | 10 ms | -93.5% | 15.30x | 153 ms | 10 ms |
| nav | import → budget | readyMs | 213 ms | 11 ms | -94.8% | 19.36x | 223 ms | 13 ms |
| nav | budget → rules | readyMs | 170 ms | 11 ms | -93.5% | 15.45x | 171 ms | 14 ms |
| nav | rules → budget | readyMs | 207 ms | 11 ms | -94.7% | 18.82x | 212 ms | 12 ms |
| nav | budget → settings | readyMs | 210 ms | 12 ms | -94.3% | 17.50x | 212 ms | 12 ms |
| nav | settings → accounts | readyMs | 401 ms | 12 ms | -97.0% | 33.42x | 406 ms | 12 ms |
| nav | accounts → transactions | readyMs | 250 ms | 23 ms | -90.8% | 10.87x | 257 ms | 23 ms |
| nav | transactions → accounts | readyMs | 378 ms | 7.0 ms | -98.1% | 54.00x | 382 ms | 8.8 ms |
| nav | accounts → review | readyMs | 575 ms | 41 ms | -92.9% | 14.02x | 578 ms | 41 ms |
| nav | review → accounts | readyMs | 381 ms | 17 ms | -95.5% | 22.41x | 381 ms | 17 ms |
| nav | accounts → import | readyMs | 153 ms | 9.0 ms | -94.1% | 17.00x | 155 ms | 11 ms |
| nav | import → accounts | readyMs | 391 ms | 11 ms | -97.2% | 35.55x | 396 ms | 12 ms |
| nav | accounts → rules | readyMs | 158 ms | 10 ms | -93.7% | 15.80x | 159 ms | 11 ms |
| nav | rules → accounts | readyMs | 379 ms | 11 ms | -97.1% | 34.45x | 387 ms | 12 ms |
| nav | accounts → settings | readyMs | 209 ms | 10 ms | -95.2% | 20.90x | 210 ms | 10 ms |
| nav | settings → transactions | readyMs | 245 ms | 22 ms | -91.0% | 11.14x | 261 ms | 22 ms |
| nav | transactions → review | readyMs | 568 ms | 42 ms | -92.6% | 13.52x | 573 ms | 43 ms |
| nav | review → transactions | readyMs | 238 ms | 26 ms | -89.1% | 9.15x | 239 ms | 27 ms |
| nav | transactions → import | readyMs | 150 ms | 3.0 ms | -98.0% | 50.00x | 156 ms | 7.5 ms |
| nav | import → transactions | readyMs | 254 ms | 22 ms | -91.3% | 11.55x | 255 ms | 22 ms |
| nav | transactions → rules | readyMs | 157 ms | 6.0 ms | -96.2% | 26.17x | 158 ms | 9.6 ms |
| nav | rules → transactions | readyMs | 249 ms | 22 ms | -91.2% | 11.32x | 249 ms | 22 ms |
| nav | transactions → settings | readyMs | 209 ms | 6.0 ms | -97.1% | 34.83x | 209 ms | 6.0 ms |
| nav | settings → review | readyMs | 583 ms | 40 ms | -93.1% | 14.57x | 608 ms | 41 ms |
| nav | review → import | readyMs | 150 ms | 5.0 ms | -96.7% | 30.00x | 156 ms | 5.9 ms |
| nav | import → review | readyMs | 579 ms | 41 ms | -92.9% | 14.12x | 589 ms | 41 ms |
| nav | review → rules | readyMs | 156 ms | 9.0 ms | -94.2% | 17.33x | 160 ms | 11 ms |
| nav | rules → review | readyMs | 583 ms | 41 ms | -93.0% | 14.22x | 586 ms | 42 ms |
| nav | review → settings | readyMs | 207 ms | 8.0 ms | -96.1% | 25.88x | 208 ms | 8.0 ms |
| nav | settings → import | readyMs | 155 ms | 9.0 ms | -94.2% | 17.22x | 157 ms | 17 ms |
| nav | import → rules | readyMs | 159 ms | 11 ms | -93.1% | 14.45x | 160 ms | 12 ms |
| nav | rules → import | readyMs | 155 ms | 11 ms | -92.9% | 14.09x | 158 ms | 11 ms |
| nav | import → settings | readyMs | 222 ms | 12 ms | -94.6% | 18.50x | 224 ms | 14 ms |
| nav | settings → rules | readyMs | 169 ms | 11 ms | -93.5% | 15.36x | 172 ms | 11 ms |
| nav | rules → settings | readyMs | 217 ms | 10 ms | -95.4% | 21.70x | 218 ms | 11 ms |
| nav | settings → overview | readyMs | 451 ms | 11 ms | -97.6% | 41.00x | 452 ms | 12 ms |
| interaction | budget-save-amount | shownMs | 343 ms | 4.0 ms | -98.8% | 85.75x | 357 ms | 4.0 ms |
| interaction | budget-save-amount | settledMs | 343 ms | 213 ms | -37.9% | 1.61x | 357 ms | 220 ms |
| interaction | transaction-recategorize | shownMs | 348 ms | 7.0 ms | -98.0% | 49.71x | 352 ms | 7.0 ms |
| interaction | transaction-recategorize | settledMs | 348 ms | 196 ms | -43.7% | 1.78x | 352 ms | 197 ms |
| interaction | rule-add | shownMs | 295 ms | 5.0 ms | -98.3% | 59.00x | 304 ms | 6.0 ms |
| interaction | rule-add | settledMs | 295 ms | 208 ms | -29.5% | 1.42x | 304 ms | 212 ms |
| interaction | review-accept-group | shownMs | 1,262 ms | 44 ms | -96.5% | 28.68x | 1,276 ms | 45 ms |
| interaction | review-accept-group | settledMs | 1,262 ms | 434 ms | -65.6% | 2.91x | 1,276 ms | 441 ms |
| interaction | review-mark-transfer | shownMs | 631 ms | 7.0 ms | -98.9% | 90.14x | 642 ms | 8.0 ms |
| interaction | review-mark-transfer | settledMs | 631 ms | 207 ms | -67.2% | 3.05x | 642 ms | 214 ms |
| interaction | settings-add-category | shownMs | 301 ms | 5.0 ms | -98.3% | 60.20x | 305 ms | 5.0 ms |
| interaction | settings-add-category | settledMs | 301 ms | 304 ms | +1.0% | 0.99x | 305 ms | 306 ms |
| interaction | budget-previous-month | settledMs | 200 ms | 160 ms | -20.0% | 1.25x | 207 ms | 162 ms |
| interaction | budget-view-combined | settledMs | 200 ms | 5.0 ms | -97.5% | 40.00x | 210 ms | 6.0 ms |
| interaction | transactions-previous-month | settledMs | 246 ms | 199 ms | -19.1% | 1.24x | 253 ms | 203 ms |
| interaction | accounts-period-all-months | settledMs | 356 ms | 169 ms | -52.5% | 2.11x | 361 ms | 177 ms |
| interaction | accounts-switch-to-eur | settledMs | 298 ms | 165 ms | -44.6% | 1.81x | 303 ms | 169 ms |
| import | 2,000 rows | doneMs | 402 ms | 411 ms | +2.2% | 0.98x | 408 ms | 414 ms |
| import | 2,000 rows | fileBytes | 124.9 KB | 124.9 KB | 0.0% | 1.00x | 124.9 KB | 124.9 KB |
| import | 10,000 rows | doneMs | 716 ms | 733 ms | +2.4% | 0.98x | 733 ms | 737 ms |
| import | 10,000 rows | fileBytes | 626.5 KB | 626.5 KB | 0.0% | 1.00x | 626.5 KB | 626.5 KB |
| auth | log in → Enter Code (/login/mfa) | readyMs | 362 ms | 359 ms | -0.8% | 1.01x | 365 ms | 364 ms |
| auth | verify code → Overview | readyMs | 807 ms | 550 ms | -31.8% | 1.47x | 830 ms | 603 ms |
| auth | log in → Set Up Authenticator (/login/mfa/setup) | readyMs | 361 ms | 362 ms | +0.3% | 1.00x | 362 ms | 367 ms |
| db | action: budget-save-amount | pgMs | 3.1 ms | 2.0 ms | -35.4% | 1.55x | 4.0 ms | 3.6 ms |
| db | action: transaction-recategorize | pgMs | 2.4 ms | 1.3 ms | -46.1% | 1.86x | 2.7 ms | 1.5 ms |
| db | action: rule-add | pgMs | 1.8 ms | 0.8 ms | -55.3% | 2.24x | 2.6 ms | 1.4 ms |
| db | action: review-accept-group | pgMs | 87 ms | 152 ms | +73.6% | 0.58x | 94 ms | 169 ms |
| db | action: review-mark-transfer | pgMs | 38 ms | 84 ms | +123.7% | 0.45x | 40 ms | 92 ms |
| db | action: settings-add-category | pgMs | 1.8 ms | 0.7 ms | -62.5% | 2.67x | 2.3 ms | 1.1 ms |
| db | action: budget-previous-month | pgMs | 2.1 ms | 2.6 ms | +24.0% | 0.81x | 3.4 ms | 2.9 ms |
| db | action: budget-view-combined | pgMs | 1.6 ms | 0.0 ms | -100.0% | – | 2.4 ms | 0.0 ms |
| db | action: transactions-previous-month | pgMs | 2.1 ms | 1.4 ms | -36.8% | 1.58x | 2.5 ms | 1.5 ms |
| db | action: accounts-period-all-months | pgMs | 9.9 ms | 13 ms | +35.2% | 0.74x | 12 ms | 14 ms |
| db | action: accounts-switch-to-eur | pgMs | 6.1 ms | 3.1 ms | -49.7% | 1.99x | 7.1 ms | 3.3 ms |
| db | import: 2,000 rows | pgMs | 39 ms | 41 ms | +3.3% | 0.97x | 40 ms | 41 ms |
| db | import: 10,000 rows | pgMs | 184 ms | 183 ms | -0.4% | 1.00x | 190 ms | 184 ms |
| db | page: login | pgMs | 0.0 ms | 0.0 ms | – | – | 0.0 ms | 0.0 ms |
| db | page: overview | pgMs | 23 ms | 23 ms | +4.2% | 0.96x | 26 ms | 29 ms |
| db | page: budget-us | pgMs | 2.4 ms | 1.6 ms | -33.6% | 1.51x | 2.4 ms | 3.2 ms |
| db | page: budget-germany | pgMs | 1.9 ms | 1.2 ms | -35.5% | 1.55x | 2.3 ms | 1.7 ms |
| db | page: budget-combined | pgMs | 1.9 ms | 1.2 ms | -40.1% | 1.67x | 2.1 ms | 1.8 ms |
| db | page: accounts-usd-card | pgMs | 16 ms | 3.6 ms | -77.0% | 4.36x | 16 ms | 3.8 ms |
| db | page: accounts-eur-girokonto | pgMs | 9.0 ms | 2.8 ms | -69.1% | 3.23x | 9.4 ms | 3.0 ms |
| db | page: accounts-usd-card-all-months | pgMs | 12 ms | 12 ms | +1.6% | 0.98x | 13 ms | 14 ms |
| db | page: transactions | pgMs | 2.5 ms | 1.0 ms | -61.8% | 2.62x | 2.6 ms | 1.0 ms |
| db | page: transactions-last-month | pgMs | 2.9 ms | 1.2 ms | -58.3% | 2.40x | 3.2 ms | 1.6 ms |
| db | page: review | pgMs | 46 ms | 65 ms | +41.5% | 0.71x | 46 ms | 78 ms |
| db | page: review-no-merchant | pgMs | 41 ms | 71 ms | +74.1% | 0.57x | 43 ms | 78 ms |
| db | page: review-transfers | pgMs | 40 ms | 68 ms | +71.4% | 0.58x | 41 ms | 72 ms |
| db | page: review-duplicates | pgMs | 38 ms | 62 ms | +61.3% | 0.62x | 42 ms | 68 ms |
| db | page: import | pgMs | 0.5 ms | 0.1 ms | -77.4% | 4.43x | 0.6 ms | 0.1 ms |
| db | page: rules | pgMs | 0.7 ms | 0.2 ms | -68.3% | 3.16x | 0.8 ms | 0.2 ms |
| db | page: settings | pgMs | 0.6 ms | 0.2 ms | -72.1% | 3.58x | 0.6 ms | 0.2 ms |
| seed | seed at scale 10 | wallMs | 14,314 ms | 14,269 ms | -0.3% | 1.00x | 14,314 ms | 14,269 ms |
