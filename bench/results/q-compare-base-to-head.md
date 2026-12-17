# q-head-lat20 against q-base-lat20

- Before: q-base-lat20, scale 1, commit 11b5894396b274197bb85897058d918913420b26, 2026-12-15T19:23:18.080Z
- After: q-head-lat20, scale 1, commit 7edddbafc0e016f5cccdfecf0136be9e3d525490, 2026-12-15T19:31:52.975Z
- Delta is the change in the median; speed-up is the before median over the after median, so above 1x is better.

| Section | Name | Metric | Before median | After median | Delta | Speed-up | Before p95 | After p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| page | login (cold) | ttfbMs | 2.0 ms | 2.0 ms | 0.0% | 1.00x | 2.0 ms | 2.0 ms |
| page | login (cold) | dclMs | 17 ms | 16 ms | -5.9% | 1.06x | 18 ms | 17 ms |
| page | login (cold) | loadMs | 33 ms | 32 ms | -3.0% | 1.03x | 34 ms | 33 ms |
| page | login (cold) | readyMs | 40 ms | 39 ms | -2.5% | 1.03x | 40 ms | 39 ms |
| page | login (cold) | transferBytes | 345.8 KB | 305.3 KB | -11.7% | 1.13x | 345.8 KB | 305.3 KB |
| page | login (cold) | jsBytes | 215.2 KB | 214.7 KB | -0.2% | 1.00x | 215.2 KB | 214.7 KB |
| page | overview (cold) | ttfbMs | 241 ms | 153 ms | -36.5% | 1.58x | 248 ms | 156 ms |
| page | overview (cold) | dclMs | 267 ms | 172 ms | -35.6% | 1.55x | 275 ms | 174 ms |
| page | overview (cold) | loadMs | 295 ms | 196 ms | -33.6% | 1.51x | 304 ms | 199 ms |
| page | overview (cold) | readyMs | 274 ms | 178 ms | -35.0% | 1.54x | 282 ms | 181 ms |
| page | overview (cold) | transferBytes | 391.4 KB | 294.7 KB | -24.7% | 1.33x | 391.4 KB | 294.7 KB |
| page | overview (cold) | jsBytes | 251.2 KB | 191.3 KB | -23.9% | 1.31x | 251.2 KB | 191.3 KB |
| page | budget-us (cold) | ttfbMs | 194 ms | 149 ms | -23.2% | 1.30x | 196 ms | 151 ms |
| page | budget-us (cold) | dclMs | 219 ms | 169 ms | -22.8% | 1.30x | 220 ms | 171 ms |
| page | budget-us (cold) | loadMs | 249 ms | 195 ms | -21.7% | 1.28x | 250 ms | 196 ms |
| page | budget-us (cold) | readyMs | 227 ms | 175 ms | -22.9% | 1.30x | 228 ms | 177 ms |
| page | budget-us (cold) | transferBytes | 394.3 KB | 292.8 KB | -25.7% | 1.35x | 394.3 KB | 292.8 KB |
| page | budget-us (cold) | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| page | budget-germany (cold) | ttfbMs | 193 ms | 149 ms | -22.8% | 1.30x | 194 ms | 151 ms |
| page | budget-germany (cold) | dclMs | 218 ms | 169 ms | -22.5% | 1.29x | 220 ms | 171 ms |
| page | budget-germany (cold) | loadMs | 247 ms | 194 ms | -21.5% | 1.27x | 248 ms | 196 ms |
| page | budget-germany (cold) | readyMs | 225 ms | 175 ms | -22.2% | 1.29x | 227 ms | 178 ms |
| page | budget-germany (cold) | transferBytes | 393.3 KB | 292.5 KB | -25.6% | 1.34x | 393.3 KB | 292.5 KB |
| page | budget-germany (cold) | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| page | budget-combined (cold) | ttfbMs | 193 ms | 149 ms | -22.8% | 1.30x | 195 ms | 151 ms |
| page | budget-combined (cold) | dclMs | 218 ms | 168 ms | -22.9% | 1.30x | 220 ms | 170 ms |
| page | budget-combined (cold) | loadMs | 247 ms | 193 ms | -21.9% | 1.28x | 248 ms | 195 ms |
| page | budget-combined (cold) | readyMs | 225 ms | 174 ms | -22.7% | 1.29x | 227 ms | 176 ms |
| page | budget-combined (cold) | transferBytes | 393.8 KB | 292.3 KB | -25.8% | 1.35x | 393.8 KB | 292.3 KB |
| page | budget-combined (cold) | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| page | accounts-usd-card (cold) | ttfbMs | 247 ms | 149 ms | -39.7% | 1.66x | 251 ms | 151 ms |
| page | accounts-usd-card (cold) | dclMs | 278 ms | 169 ms | -39.2% | 1.64x | 280 ms | 171 ms |
| page | accounts-usd-card (cold) | loadMs | 312 ms | 198 ms | -36.5% | 1.58x | 314 ms | 201 ms |
| page | accounts-usd-card (cold) | readyMs | 289 ms | 178 ms | -38.4% | 1.62x | 291 ms | 181 ms |
| page | accounts-usd-card (cold) | transferBytes | 407.2 KB | 300.2 KB | -26.3% | 1.36x | 407.2 KB | 300.2 KB |
| page | accounts-usd-card (cold) | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| page | accounts-eur-girokonto (cold) | ttfbMs | 243 ms | 148 ms | -39.1% | 1.64x | 244 ms | 150 ms |
| page | accounts-eur-girokonto (cold) | dclMs | 272 ms | 169 ms | -37.9% | 1.61x | 274 ms | 171 ms |
| page | accounts-eur-girokonto (cold) | loadMs | 303 ms | 195 ms | -35.6% | 1.55x | 305 ms | 196 ms |
| page | accounts-eur-girokonto (cold) | readyMs | 280 ms | 176 ms | -37.1% | 1.59x | 282 ms | 177 ms |
| page | accounts-eur-girokonto (cold) | transferBytes | 396.2 KB | 289.0 KB | -27.0% | 1.37x | 396.2 KB | 289.1 KB |
| page | accounts-eur-girokonto (cold) | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| page | accounts-usd-card-all-months (cold) | ttfbMs | 244 ms | 149 ms | -38.9% | 1.64x | 246 ms | 152 ms |
| page | accounts-usd-card-all-months (cold) | dclMs | 273 ms | 169 ms | -38.1% | 1.62x | 275 ms | 172 ms |
| page | accounts-usd-card-all-months (cold) | loadMs | 307 ms | 198 ms | -35.5% | 1.55x | 309 ms | 201 ms |
| page | accounts-usd-card-all-months (cold) | readyMs | 284 ms | 179 ms | -37.0% | 1.59x | 286 ms | 181 ms |
| page | accounts-usd-card-all-months (cold) | transferBytes | 407.2 KB | 300.2 KB | -26.3% | 1.36x | 407.2 KB | 300.2 KB |
| page | accounts-usd-card-all-months (cold) | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| page | transactions (cold) | ttfbMs | 199 ms | 152 ms | -23.6% | 1.31x | 200 ms | 153 ms |
| page | transactions (cold) | dclMs | 222 ms | 172 ms | -22.5% | 1.29x | 225 ms | 173 ms |
| page | transactions (cold) | loadMs | 261 ms | 206 ms | -21.1% | 1.27x | 263 ms | 208 ms |
| page | transactions (cold) | readyMs | 236 ms | 185 ms | -21.6% | 1.28x | 239 ms | 186 ms |
| page | transactions (cold) | transferBytes | 404.7 KB | 298.2 KB | -26.3% | 1.36x | 404.7 KB | 298.3 KB |
| page | transactions (cold) | jsBytes | 257.3 KB | 191.5 KB | -25.6% | 1.34x | 257.3 KB | 191.5 KB |
| page | transactions-last-month (cold) | ttfbMs | 198 ms | 153 ms | -22.7% | 1.29x | 202 ms | 155 ms |
| page | transactions-last-month (cold) | dclMs | 222 ms | 173 ms | -22.1% | 1.28x | 227 ms | 175 ms |
| page | transactions-last-month (cold) | loadMs | 266 ms | 213 ms | -19.9% | 1.25x | 271 ms | 216 ms |
| page | transactions-last-month (cold) | readyMs | 241 ms | 191 ms | -20.7% | 1.26x | 246 ms | 193 ms |
| page | transactions-last-month (cold) | transferBytes | 410.5 KB | 304.1 KB | -25.9% | 1.35x | 410.5 KB | 304.1 KB |
| page | transactions-last-month (cold) | jsBytes | 257.3 KB | 191.5 KB | -25.6% | 1.34x | 257.3 KB | 191.5 KB |
| page | review (cold) | ttfbMs | 202 ms | 158 ms | -21.8% | 1.28x | 204 ms | 160 ms |
| page | review (cold) | dclMs | 225 ms | 177 ms | -21.3% | 1.27x | 227 ms | 179 ms |
| page | review (cold) | loadMs | 261 ms | 215 ms | -17.6% | 1.21x | 263 ms | 216 ms |
| page | review (cold) | readyMs | 238 ms | 195 ms | -18.1% | 1.22x | 240 ms | 197 ms |
| page | review (cold) | transferBytes | 422.2 KB | 358.2 KB | -15.2% | 1.18x | 422.2 KB | 358.2 KB |
| page | review (cold) | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| page | review-no-merchant (cold) | ttfbMs | 198 ms | 154 ms | -22.2% | 1.29x | 201 ms | 157 ms |
| page | review-no-merchant (cold) | dclMs | 221 ms | 174 ms | -21.3% | 1.27x | 225 ms | 178 ms |
| page | review-no-merchant (cold) | loadMs | 253 ms | 201 ms | -20.6% | 1.26x | 257 ms | 205 ms |
| page | review-no-merchant (cold) | readyMs | 230 ms | 183 ms | -20.4% | 1.26x | 235 ms | 187 ms |
| page | review-no-merchant (cold) | transferBytes | 403.7 KB | 354.9 KB | -12.1% | 1.14x | 403.7 KB | 354.9 KB |
| page | review-no-merchant (cold) | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| page | review-transfers (cold) | ttfbMs | 199 ms | 158 ms | -20.6% | 1.26x | 200 ms | 160 ms |
| page | review-transfers (cold) | dclMs | 223 ms | 177 ms | -20.6% | 1.26x | 224 ms | 180 ms |
| page | review-transfers (cold) | loadMs | 253 ms | 204 ms | -19.4% | 1.24x | 254 ms | 206 ms |
| page | review-transfers (cold) | readyMs | 231 ms | 186 ms | -19.5% | 1.24x | 232 ms | 188 ms |
| page | review-transfers (cold) | transferBytes | 403.9 KB | 354.8 KB | -12.2% | 1.14x | 403.9 KB | 354.8 KB |
| page | review-transfers (cold) | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| page | review-duplicates (cold) | ttfbMs | 198 ms | 154 ms | -22.2% | 1.29x | 199 ms | 157 ms |
| page | review-duplicates (cold) | dclMs | 221 ms | 174 ms | -21.3% | 1.27x | 223 ms | 176 ms |
| page | review-duplicates (cold) | loadMs | 248 ms | 198 ms | -20.2% | 1.25x | 250 ms | 201 ms |
| page | review-duplicates (cold) | readyMs | 228 ms | 180 ms | -21.1% | 1.27x | 229 ms | 183 ms |
| page | review-duplicates (cold) | transferBytes | 402.4 KB | 354.1 KB | -12.0% | 1.14x | 402.4 KB | 354.1 KB |
| page | review-duplicates (cold) | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| page | import (cold) | ttfbMs | 143 ms | 145 ms | +1.4% | 0.99x | 146 ms | 146 ms |
| page | import (cold) | dclMs | 166 ms | 166 ms | 0.0% | 1.00x | 169 ms | 168 ms |
| page | import (cold) | loadMs | 192 ms | 189 ms | -1.6% | 1.02x | 194 ms | 191 ms |
| page | import (cold) | readyMs | 171 ms | 171 ms | 0.0% | 1.00x | 174 ms | 172 ms |
| page | import (cold) | transferBytes | 387.9 KB | 280.1 KB | -27.8% | 1.39x | 387.9 KB | 280.1 KB |
| page | import (cold) | jsBytes | 251.9 KB | 184.6 KB | -26.7% | 1.36x | 251.9 KB | 184.6 KB |
| page | rules (cold) | ttfbMs | 147 ms | 148 ms | +0.7% | 0.99x | 148 ms | 149 ms |
| page | rules (cold) | dclMs | 169 ms | 168 ms | -0.6% | 1.01x | 170 ms | 171 ms |
| page | rules (cold) | loadMs | 198 ms | 198 ms | 0.0% | 1.00x | 199 ms | 200 ms |
| page | rules (cold) | readyMs | 177 ms | 179 ms | +1.1% | 0.99x | 178 ms | 182 ms |
| page | rules (cold) | transferBytes | 397.7 KB | 328.9 KB | -17.3% | 1.21x | 397.7 KB | 329.0 KB |
| page | rules (cold) | jsBytes | 258.3 KB | 190.7 KB | -26.2% | 1.35x | 258.3 KB | 190.7 KB |
| page | settings (cold) | ttfbMs | 146 ms | 146 ms | 0.0% | 1.00x | 148 ms | 148 ms |
| page | settings (cold) | dclMs | 169 ms | 166 ms | -1.8% | 1.02x | 170 ms | 170 ms |
| page | settings (cold) | loadMs | 197 ms | 192 ms | -2.5% | 1.03x | 197 ms | 195 ms |
| page | settings (cold) | readyMs | 176 ms | 172 ms | -2.3% | 1.02x | 176 ms | 176 ms |
| page | settings (cold) | transferBytes | 392.2 KB | 285.1 KB | -27.3% | 1.38x | 392.2 KB | 285.1 KB |
| page | settings (cold) | jsBytes | 253.8 KB | 187.2 KB | -26.2% | 1.36x | 253.8 KB | 187.2 KB |
| page | login (warm) | ttfbMs | 1.0 ms | 1.0 ms | 0.0% | 1.00x | 1.0 ms | 1.0 ms |
| page | login (warm) | dclMs | 5.0 ms | 4.0 ms | -20.0% | 1.25x | 5.0 ms | 5.0 ms |
| page | login (warm) | loadMs | 8.0 ms | 8.0 ms | 0.0% | 1.00x | 9.0 ms | 8.0 ms |
| page | login (warm) | readyMs | 11 ms | 14 ms | +27.3% | 0.79x | 14 ms | 15 ms |
| page | login (warm) | transferBytes | 117.4 KB | 77.1 KB | -34.4% | 1.52x | 117.4 KB | 77.1 KB |
| page | login (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | overview (warm) | ttfbMs | 241 ms | 153 ms | -36.5% | 1.58x | 245 ms | 154 ms |
| page | overview (warm) | dclMs | 252 ms | 159 ms | -36.9% | 1.58x | 257 ms | 164 ms |
| page | overview (warm) | loadMs | 268 ms | 169 ms | -36.9% | 1.59x | 273 ms | 173 ms |
| page | overview (warm) | readyMs | 266 ms | 168 ms | -36.8% | 1.58x | 271 ms | 172 ms |
| page | overview (warm) | transferBytes | 127.2 KB | 90.0 KB | -29.2% | 1.41x | 127.2 KB | 104.0 KB |
| page | overview (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-us (warm) | ttfbMs | 194 ms | 149 ms | -23.2% | 1.30x | 195 ms | 152 ms |
| page | budget-us (warm) | dclMs | 206 ms | 158 ms | -23.3% | 1.30x | 209 ms | 162 ms |
| page | budget-us (warm) | loadMs | 219 ms | 169 ms | -22.8% | 1.30x | 221 ms | 173 ms |
| page | budget-us (warm) | readyMs | 216 ms | 167 ms | -22.7% | 1.29x | 218 ms | 172 ms |
| page | budget-us (warm) | transferBytes | 126.5 KB | 88.1 KB | -30.3% | 1.44x | 140.3 KB | 97.9 KB |
| page | budget-us (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-germany (warm) | ttfbMs | 193 ms | 150 ms | -22.3% | 1.29x | 196 ms | 153 ms |
| page | budget-germany (warm) | dclMs | 206 ms | 160 ms | -22.3% | 1.29x | 211 ms | 163 ms |
| page | budget-germany (warm) | loadMs | 221 ms | 170 ms | -23.1% | 1.30x | 227 ms | 174 ms |
| page | budget-germany (warm) | readyMs | 217 ms | 168 ms | -22.6% | 1.29x | 224 ms | 173 ms |
| page | budget-germany (warm) | transferBytes | 125.5 KB | 87.9 KB | -30.0% | 1.43x | 135.2 KB | 97.6 KB |
| page | budget-germany (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-combined (warm) | ttfbMs | 194 ms | 150 ms | -22.7% | 1.29x | 197 ms | 152 ms |
| page | budget-combined (warm) | dclMs | 206 ms | 160 ms | -22.3% | 1.29x | 210 ms | 162 ms |
| page | budget-combined (warm) | loadMs | 219 ms | 171 ms | -21.9% | 1.28x | 225 ms | 172 ms |
| page | budget-combined (warm) | readyMs | 217 ms | 169 ms | -22.1% | 1.28x | 223 ms | 171 ms |
| page | budget-combined (warm) | transferBytes | 126.0 KB | 87.6 KB | -30.5% | 1.44x | 135.7 KB | 101.6 KB |
| page | budget-combined (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-usd-card (warm) | ttfbMs | 247 ms | 150 ms | -39.3% | 1.65x | 250 ms | 153 ms |
| page | accounts-usd-card (warm) | dclMs | 259 ms | 159 ms | -38.6% | 1.63x | 266 ms | 164 ms |
| page | accounts-usd-card (warm) | loadMs | 281 ms | 174 ms | -38.1% | 1.61x | 288 ms | 179 ms |
| page | accounts-usd-card (warm) | readyMs | 277 ms | 172 ms | -37.9% | 1.61x | 285 ms | 177 ms |
| page | accounts-usd-card (warm) | transferBytes | 139.7 KB | 98.7 KB | -29.3% | 1.42x | 149.3 KB | 108.4 KB |
| page | accounts-usd-card (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-eur-girokonto (warm) | ttfbMs | 243 ms | 149 ms | -38.7% | 1.63x | 248 ms | 151 ms |
| page | accounts-eur-girokonto (warm) | dclMs | 260 ms | 157 ms | -39.6% | 1.66x | 261 ms | 165 ms |
| page | accounts-eur-girokonto (warm) | loadMs | 277 ms | 168 ms | -39.4% | 1.65x | 281 ms | 172 ms |
| page | accounts-eur-girokonto (warm) | readyMs | 275 ms | 166 ms | -39.6% | 1.66x | 277 ms | 170 ms |
| page | accounts-eur-girokonto (warm) | transferBytes | 128.6 KB | 87.5 KB | -31.9% | 1.47x | 142.4 KB | 87.6 KB |
| page | accounts-eur-girokonto (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-usd-card-all-months (warm) | ttfbMs | 245 ms | 148 ms | -39.6% | 1.66x | 250 ms | 152 ms |
| page | accounts-usd-card-all-months (warm) | dclMs | 260 ms | 158 ms | -39.2% | 1.65x | 266 ms | 162 ms |
| page | accounts-usd-card-all-months (warm) | loadMs | 280 ms | 173 ms | -38.2% | 1.62x | 288 ms | 176 ms |
| page | accounts-usd-card-all-months (warm) | readyMs | 278 ms | 171 ms | -38.5% | 1.63x | 286 ms | 175 ms |
| page | accounts-usd-card-all-months (warm) | transferBytes | 139.7 KB | 98.7 KB | -29.3% | 1.42x | 153.4 KB | 112.7 KB |
| page | accounts-usd-card-all-months (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | transactions (warm) | ttfbMs | 196 ms | 150 ms | -23.5% | 1.31x | 197 ms | 152 ms |
| page | transactions (warm) | dclMs | 210 ms | 161 ms | -23.3% | 1.30x | 219 ms | 178 ms |
| page | transactions (warm) | loadMs | 233 ms | 184 ms | -21.0% | 1.27x | 235 ms | 187 ms |
| page | transactions (warm) | readyMs | 230 ms | 178 ms | -22.6% | 1.29x | 232 ms | 182 ms |
| page | transactions (warm) | transferBytes | 134.4 KB | 93.4 KB | -30.5% | 1.44x | 144.0 KB | 107.4 KB |
| page | transactions (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | transactions-last-month (warm) | ttfbMs | 196 ms | 152 ms | -22.4% | 1.29x | 198 ms | 155 ms |
| page | transactions-last-month (warm) | dclMs | 211 ms | 164 ms | -22.3% | 1.29x | 232 ms | 180 ms |
| page | transactions-last-month (warm) | loadMs | 241 ms | 191 ms | -20.7% | 1.26x | 244 ms | 197 ms |
| page | transactions-last-month (warm) | readyMs | 236 ms | 188 ms | -20.3% | 1.26x | 240 ms | 192 ms |
| page | transactions-last-month (warm) | transferBytes | 140.2 KB | 99.2 KB | -29.3% | 1.41x | 154.0 KB | 108.9 KB |
| page | transactions-last-month (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review (warm) | ttfbMs | 200 ms | 159 ms | -20.5% | 1.26x | 205 ms | 161 ms |
| page | review (warm) | dclMs | 215 ms | 167 ms | -22.3% | 1.29x | 228 ms | 170 ms |
| page | review (warm) | loadMs | 234 ms | 186 ms | -20.5% | 1.26x | 237 ms | 189 ms |
| page | review (warm) | readyMs | 228 ms | 184 ms | -19.3% | 1.24x | 233 ms | 187 ms |
| page | review (warm) | transferBytes | 144.8 KB | 105.6 KB | -27.1% | 1.37x | 154.5 KB | 105.6 KB |
| page | review (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-no-merchant (warm) | ttfbMs | 198 ms | 156 ms | -21.2% | 1.27x | 201 ms | 161 ms |
| page | review-no-merchant (warm) | dclMs | 208 ms | 168 ms | -19.2% | 1.24x | 215 ms | 171 ms |
| page | review-no-merchant (warm) | loadMs | 222 ms | 178 ms | -19.8% | 1.25x | 228 ms | 184 ms |
| page | review-no-merchant (warm) | readyMs | 220 ms | 177 ms | -19.5% | 1.24x | 225 ms | 182 ms |
| page | review-no-merchant (warm) | transferBytes | 126.3 KB | 102.4 KB | -19.0% | 1.23x | 126.3 KB | 140.1 KB |
| page | review-no-merchant (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-transfers (warm) | ttfbMs | 199 ms | 158 ms | -20.6% | 1.26x | 202 ms | 159 ms |
| page | review-transfers (warm) | dclMs | 211 ms | 167 ms | -20.9% | 1.26x | 213 ms | 170 ms |
| page | review-transfers (warm) | loadMs | 222 ms | 179 ms | -19.4% | 1.24x | 226 ms | 181 ms |
| page | review-transfers (warm) | readyMs | 221 ms | 177 ms | -19.9% | 1.25x | 225 ms | 179 ms |
| page | review-transfers (warm) | transferBytes | 126.5 KB | 102.2 KB | -19.2% | 1.24x | 136.2 KB | 156.1 KB |
| page | review-transfers (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-duplicates (warm) | ttfbMs | 198 ms | 156 ms | -21.2% | 1.27x | 201 ms | 159 ms |
| page | review-duplicates (warm) | dclMs | 209 ms | 167 ms | -20.1% | 1.25x | 215 ms | 171 ms |
| page | review-duplicates (warm) | loadMs | 220 ms | 172 ms | -21.8% | 1.28x | 224 ms | 177 ms |
| page | review-duplicates (warm) | readyMs | 219 ms | 171 ms | -21.9% | 1.28x | 223 ms | 175 ms |
| page | review-duplicates (warm) | transferBytes | 125.1 KB | 101.6 KB | -18.8% | 1.23x | 138.9 KB | 155.5 KB |
| page | review-duplicates (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | import (warm) | ttfbMs | 142 ms | 145 ms | +2.1% | 0.98x | 145 ms | 146 ms |
| page | import (warm) | dclMs | 152 ms | 156 ms | +2.6% | 0.97x | 156 ms | 157 ms |
| page | import (warm) | loadMs | 162 ms | 164 ms | +1.2% | 0.99x | 166 ms | 167 ms |
| page | import (warm) | readyMs | 161 ms | 158 ms | -1.9% | 1.02x | 165 ms | 165 ms |
| page | import (warm) | transferBytes | 123.1 KB | 82.2 KB | -33.2% | 1.50x | 136.9 KB | 92.0 KB |
| page | import (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | rules (warm) | ttfbMs | 146 ms | 148 ms | +1.4% | 0.99x | 147 ms | 150 ms |
| page | rules (warm) | dclMs | 155 ms | 157 ms | +1.3% | 0.99x | 158 ms | 159 ms |
| page | rules (warm) | loadMs | 167 ms | 169 ms | +1.2% | 0.99x | 170 ms | 171 ms |
| page | rules (warm) | readyMs | 166 ms | 167 ms | +0.6% | 0.99x | 169 ms | 169 ms |
| page | rules (warm) | transferBytes | 126.5 KB | 85.0 KB | -32.8% | 1.49x | 140.3 KB | 139.0 KB |
| page | rules (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | settings (warm) | ttfbMs | 144 ms | 146 ms | +1.4% | 0.99x | 146 ms | 150 ms |
| page | settings (warm) | dclMs | 154 ms | 156 ms | +1.3% | 0.99x | 157 ms | 159 ms |
| page | settings (warm) | loadMs | 166 ms | 167 ms | +0.6% | 0.99x | 167 ms | 172 ms |
| page | settings (warm) | readyMs | 163 ms | 166 ms | +1.8% | 0.98x | 165 ms | 170 ms |
| page | settings (warm) | transferBytes | 125.4 KB | 84.5 KB | -32.6% | 1.48x | 139.2 KB | 94.3 KB |
| page | settings (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| first-hit | login | ttfbMs | 5.0 ms | 6.0 ms | +20.0% | 0.83x | 5.0 ms | 6.0 ms |
| first-hit | login | dclMs | 27 ms | 26 ms | -3.7% | 1.04x | 27 ms | 26 ms |
| first-hit | login | loadMs | 45 ms | 45 ms | 0.0% | 1.00x | 45 ms | 45 ms |
| first-hit | login | readyMs | 103 ms | 95 ms | -7.8% | 1.08x | 103 ms | 95 ms |
| first-hit | login | transferBytes | 345.8 KB | 305.3 KB | -11.7% | 1.13x | 345.8 KB | 305.3 KB |
| first-hit | login | jsBytes | 215.2 KB | 214.7 KB | -0.2% | 1.00x | 215.2 KB | 214.7 KB |
| first-hit | overview | ttfbMs | 250 ms | 166 ms | -33.6% | 1.51x | 250 ms | 166 ms |
| first-hit | overview | dclMs | 278 ms | 191 ms | -31.3% | 1.46x | 278 ms | 191 ms |
| first-hit | overview | loadMs | 305 ms | 215 ms | -29.5% | 1.42x | 305 ms | 215 ms |
| first-hit | overview | readyMs | 284 ms | 197 ms | -30.6% | 1.44x | 284 ms | 197 ms |
| first-hit | overview | transferBytes | 391.4 KB | 294.7 KB | -24.7% | 1.33x | 391.4 KB | 294.7 KB |
| first-hit | overview | jsBytes | 251.2 KB | 191.3 KB | -23.9% | 1.31x | 251.2 KB | 191.3 KB |
| first-hit | budget-us | ttfbMs | 206 ms | 157 ms | -23.8% | 1.31x | 206 ms | 157 ms |
| first-hit | budget-us | dclMs | 228 ms | 174 ms | -23.7% | 1.31x | 228 ms | 174 ms |
| first-hit | budget-us | loadMs | 257 ms | 199 ms | -22.6% | 1.29x | 257 ms | 199 ms |
| first-hit | budget-us | readyMs | 235 ms | 182 ms | -22.6% | 1.29x | 235 ms | 182 ms |
| first-hit | budget-us | transferBytes | 394.3 KB | 292.8 KB | -25.7% | 1.35x | 394.3 KB | 292.8 KB |
| first-hit | budget-us | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| first-hit | budget-germany | ttfbMs | 201 ms | 153 ms | -23.9% | 1.31x | 201 ms | 153 ms |
| first-hit | budget-germany | dclMs | 224 ms | 172 ms | -23.2% | 1.30x | 224 ms | 172 ms |
| first-hit | budget-germany | loadMs | 253 ms | 197 ms | -22.1% | 1.28x | 253 ms | 197 ms |
| first-hit | budget-germany | readyMs | 231 ms | 178 ms | -22.9% | 1.30x | 231 ms | 178 ms |
| first-hit | budget-germany | transferBytes | 393.3 KB | 292.5 KB | -25.6% | 1.34x | 393.3 KB | 292.5 KB |
| first-hit | budget-germany | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| first-hit | budget-combined | ttfbMs | 201 ms | 151 ms | -24.9% | 1.33x | 201 ms | 151 ms |
| first-hit | budget-combined | dclMs | 224 ms | 171 ms | -23.7% | 1.31x | 224 ms | 171 ms |
| first-hit | budget-combined | loadMs | 252 ms | 195 ms | -22.6% | 1.29x | 252 ms | 195 ms |
| first-hit | budget-combined | readyMs | 231 ms | 177 ms | -23.4% | 1.31x | 231 ms | 177 ms |
| first-hit | budget-combined | transferBytes | 393.8 KB | 292.3 KB | -25.8% | 1.35x | 393.8 KB | 292.3 KB |
| first-hit | budget-combined | jsBytes | 254.8 KB | 191.3 KB | -24.9% | 1.33x | 254.8 KB | 191.3 KB |
| first-hit | accounts-usd-card | ttfbMs | 261 ms | 163 ms | -37.5% | 1.60x | 261 ms | 163 ms |
| first-hit | accounts-usd-card | dclMs | 287 ms | 184 ms | -35.9% | 1.56x | 287 ms | 184 ms |
| first-hit | accounts-usd-card | loadMs | 320 ms | 212 ms | -33.8% | 1.51x | 320 ms | 212 ms |
| first-hit | accounts-usd-card | readyMs | 298 ms | 192 ms | -35.6% | 1.55x | 298 ms | 192 ms |
| first-hit | accounts-usd-card | transferBytes | 407.2 KB | 300.2 KB | -26.3% | 1.36x | 407.2 KB | 300.2 KB |
| first-hit | accounts-usd-card | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| first-hit | accounts-eur-girokonto | ttfbMs | 248 ms | 154 ms | -37.9% | 1.61x | 248 ms | 154 ms |
| first-hit | accounts-eur-girokonto | dclMs | 279 ms | 173 ms | -38.0% | 1.61x | 279 ms | 173 ms |
| first-hit | accounts-eur-girokonto | loadMs | 308 ms | 198 ms | -35.7% | 1.56x | 308 ms | 198 ms |
| first-hit | accounts-eur-girokonto | readyMs | 286 ms | 180 ms | -37.1% | 1.59x | 286 ms | 180 ms |
| first-hit | accounts-eur-girokonto | transferBytes | 396.2 KB | 289.1 KB | -27.0% | 1.37x | 396.2 KB | 289.1 KB |
| first-hit | accounts-eur-girokonto | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| first-hit | accounts-usd-card-all-months | ttfbMs | 251 ms | 154 ms | -38.6% | 1.63x | 251 ms | 154 ms |
| first-hit | accounts-usd-card-all-months | dclMs | 279 ms | 175 ms | -37.3% | 1.59x | 279 ms | 175 ms |
| first-hit | accounts-usd-card-all-months | loadMs | 313 ms | 204 ms | -34.8% | 1.53x | 313 ms | 204 ms |
| first-hit | accounts-usd-card-all-months | readyMs | 290 ms | 184 ms | -36.6% | 1.58x | 290 ms | 184 ms |
| first-hit | accounts-usd-card-all-months | transferBytes | 407.2 KB | 300.1 KB | -26.3% | 1.36x | 407.2 KB | 300.1 KB |
| first-hit | accounts-usd-card-all-months | jsBytes | 254.6 KB | 188.1 KB | -26.1% | 1.35x | 254.6 KB | 188.1 KB |
| first-hit | transactions | ttfbMs | 209 ms | 164 ms | -21.5% | 1.27x | 209 ms | 164 ms |
| first-hit | transactions | dclMs | 230 ms | 182 ms | -20.9% | 1.26x | 230 ms | 182 ms |
| first-hit | transactions | loadMs | 269 ms | 216 ms | -19.7% | 1.25x | 269 ms | 216 ms |
| first-hit | transactions | readyMs | 245 ms | 196 ms | -20.0% | 1.25x | 245 ms | 196 ms |
| first-hit | transactions | transferBytes | 404.7 KB | 298.2 KB | -26.3% | 1.36x | 404.7 KB | 298.2 KB |
| first-hit | transactions | jsBytes | 257.3 KB | 191.5 KB | -25.6% | 1.34x | 257.3 KB | 191.5 KB |
| first-hit | transactions-last-month | ttfbMs | 201 ms | 155 ms | -22.9% | 1.30x | 201 ms | 155 ms |
| first-hit | transactions-last-month | dclMs | 223 ms | 176 ms | -21.1% | 1.27x | 223 ms | 176 ms |
| first-hit | transactions-last-month | loadMs | 268 ms | 216 ms | -19.4% | 1.24x | 268 ms | 216 ms |
| first-hit | transactions-last-month | readyMs | 242 ms | 195 ms | -19.4% | 1.24x | 242 ms | 195 ms |
| first-hit | transactions-last-month | transferBytes | 410.5 KB | 304.1 KB | -25.9% | 1.35x | 410.5 KB | 304.1 KB |
| first-hit | transactions-last-month | jsBytes | 257.3 KB | 191.5 KB | -25.6% | 1.34x | 257.3 KB | 191.5 KB |
| first-hit | review | ttfbMs | 204 ms | 171 ms | -16.2% | 1.19x | 204 ms | 171 ms |
| first-hit | review | dclMs | 225 ms | 189 ms | -16.0% | 1.19x | 225 ms | 189 ms |
| first-hit | review | loadMs | 260 ms | 230 ms | -11.5% | 1.13x | 260 ms | 230 ms |
| first-hit | review | readyMs | 237 ms | 211 ms | -11.0% | 1.12x | 237 ms | 211 ms |
| first-hit | review | transferBytes | 422.2 KB | 358.2 KB | -15.2% | 1.18x | 422.2 KB | 358.2 KB |
| first-hit | review | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| first-hit | review-no-merchant | ttfbMs | 198 ms | 157 ms | -20.7% | 1.26x | 198 ms | 157 ms |
| first-hit | review-no-merchant | dclMs | 219 ms | 177 ms | -19.2% | 1.24x | 219 ms | 177 ms |
| first-hit | review-no-merchant | loadMs | 250 ms | 208 ms | -16.8% | 1.20x | 250 ms | 208 ms |
| first-hit | review-no-merchant | readyMs | 228 ms | 190 ms | -16.7% | 1.20x | 228 ms | 190 ms |
| first-hit | review-no-merchant | transferBytes | 403.7 KB | 354.9 KB | -12.1% | 1.14x | 403.7 KB | 354.9 KB |
| first-hit | review-no-merchant | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| first-hit | review-transfers | ttfbMs | 200 ms | 158 ms | -21.0% | 1.27x | 200 ms | 158 ms |
| first-hit | review-transfers | dclMs | 223 ms | 177 ms | -20.6% | 1.26x | 223 ms | 177 ms |
| first-hit | review-transfers | loadMs | 254 ms | 204 ms | -19.7% | 1.25x | 254 ms | 204 ms |
| first-hit | review-transfers | readyMs | 232 ms | 186 ms | -19.8% | 1.25x | 232 ms | 186 ms |
| first-hit | review-transfers | transferBytes | 403.9 KB | 354.8 KB | -12.2% | 1.14x | 403.9 KB | 354.8 KB |
| first-hit | review-transfers | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| first-hit | review-duplicates | ttfbMs | 201 ms | 154 ms | -23.4% | 1.31x | 201 ms | 154 ms |
| first-hit | review-duplicates | dclMs | 223 ms | 174 ms | -22.0% | 1.28x | 223 ms | 174 ms |
| first-hit | review-duplicates | loadMs | 250 ms | 198 ms | -20.8% | 1.26x | 250 ms | 198 ms |
| first-hit | review-duplicates | readyMs | 230 ms | 180 ms | -21.7% | 1.28x | 230 ms | 180 ms |
| first-hit | review-duplicates | transferBytes | 402.4 KB | 354.1 KB | -12.0% | 1.14x | 402.4 KB | 354.1 KB |
| first-hit | review-duplicates | jsBytes | 264.4 KB | 199.4 KB | -24.6% | 1.33x | 264.4 KB | 199.4 KB |
| first-hit | import | ttfbMs | 148 ms | 150 ms | +1.4% | 0.99x | 148 ms | 150 ms |
| first-hit | import | dclMs | 170 ms | 171 ms | +0.6% | 0.99x | 170 ms | 171 ms |
| first-hit | import | loadMs | 196 ms | 194 ms | -1.0% | 1.01x | 196 ms | 194 ms |
| first-hit | import | readyMs | 175 ms | 176 ms | +0.6% | 0.99x | 175 ms | 176 ms |
| first-hit | import | transferBytes | 387.9 KB | 280.1 KB | -27.8% | 1.39x | 387.9 KB | 280.1 KB |
| first-hit | import | jsBytes | 251.9 KB | 184.6 KB | -26.7% | 1.36x | 251.9 KB | 184.6 KB |
| first-hit | rules | ttfbMs | 149 ms | 154 ms | +3.4% | 0.97x | 149 ms | 154 ms |
| first-hit | rules | dclMs | 170 ms | 173 ms | +1.8% | 0.98x | 170 ms | 173 ms |
| first-hit | rules | loadMs | 199 ms | 202 ms | +1.5% | 0.99x | 199 ms | 202 ms |
| first-hit | rules | readyMs | 178 ms | 183 ms | +2.8% | 0.97x | 178 ms | 183 ms |
| first-hit | rules | transferBytes | 397.6 KB | 328.9 KB | -17.3% | 1.21x | 397.6 KB | 328.9 KB |
| first-hit | rules | jsBytes | 258.3 KB | 190.7 KB | -26.2% | 1.35x | 258.3 KB | 190.7 KB |
| first-hit | settings | ttfbMs | 150 ms | 152 ms | +1.3% | 0.99x | 150 ms | 152 ms |
| first-hit | settings | dclMs | 172 ms | 172 ms | 0.0% | 1.00x | 172 ms | 172 ms |
| first-hit | settings | loadMs | 200 ms | 197 ms | -1.5% | 1.02x | 200 ms | 197 ms |
| first-hit | settings | readyMs | 179 ms | 178 ms | -0.6% | 1.01x | 179 ms | 178 ms |
| first-hit | settings | transferBytes | 392.2 KB | 285.1 KB | -27.3% | 1.38x | 392.2 KB | 285.1 KB |
| first-hit | settings | jsBytes | 253.8 KB | 187.2 KB | -26.2% | 1.36x | 253.8 KB | 187.2 KB |
| nav | overview → budget | readyMs | 201 ms | 167 ms | -16.9% | 1.20x | 203 ms | 171 ms |
| nav | budget → overview | readyMs | 258 ms | 7.0 ms | -97.3% | 36.86x | 259 ms | 7.0 ms |
| nav | overview → accounts | readyMs | 275 ms | 164 ms | -40.4% | 1.68x | 275 ms | 164 ms |
| nav | accounts → overview | readyMs | 250 ms | 5.0 ms | -98.0% | 50.00x | 251 ms | 5.9 ms |
| nav | overview → transactions | readyMs | 238 ms | 174 ms | -26.9% | 1.37x | 238 ms | 176 ms |
| nav | transactions → overview | readyMs | 257 ms | 5.0 ms | -98.1% | 51.40x | 257 ms | 5.0 ms |
| nav | overview → review | readyMs | 246 ms | 188 ms | -23.6% | 1.31x | 250 ms | 190 ms |
| nav | review → overview | readyMs | 259 ms | 7.0 ms | -97.3% | 37.00x | 261 ms | 7.9 ms |
| nav | overview → import | readyMs | 158 ms | 151 ms | -4.4% | 1.05x | 168 ms | 155 ms |
| nav | import → overview | readyMs | 254 ms | 7.0 ms | -97.2% | 36.29x | 256 ms | 7.0 ms |
| nav | overview → rules | readyMs | 170 ms | 160 ms | -5.9% | 1.06x | 174 ms | 163 ms |
| nav | rules → overview | readyMs | 258 ms | 7.0 ms | -97.3% | 36.86x | 259 ms | 8.8 ms |
| nav | overview → settings | readyMs | 218 ms | 161 ms | -26.1% | 1.35x | 221 ms | 163 ms |
| nav | settings → budget | readyMs | 219 ms | 8.0 ms | -96.3% | 27.38x | 220 ms | 8.0 ms |
| nav | budget → accounts | readyMs | 274 ms | 161 ms | -41.2% | 1.70x | 276 ms | 162 ms |
| nav | accounts → budget | readyMs | 215 ms | 8.0 ms | -96.3% | 26.88x | 220 ms | 8.9 ms |
| nav | budget → transactions | readyMs | 232 ms | 13 ms | -94.4% | 17.85x | 238 ms | 13 ms |
| nav | transactions → budget | readyMs | 207 ms | 5.0 ms | -97.6% | 41.40x | 209 ms | 5.9 ms |
| nav | budget → review | readyMs | 227 ms | 12 ms | -94.7% | 18.92x | 235 ms | 12 ms |
| nav | review → budget | readyMs | 209 ms | 9.0 ms | -95.7% | 23.22x | 215 ms | 9.0 ms |
| nav | budget → import | readyMs | 156 ms | 11 ms | -92.9% | 14.18x | 160 ms | 12 ms |
| nav | import → budget | readyMs | 219 ms | 13 ms | -94.1% | 16.85x | 222 ms | 14 ms |
| nav | budget → rules | readyMs | 167 ms | 12 ms | -92.8% | 13.92x | 171 ms | 12 ms |
| nav | rules → budget | readyMs | 214 ms | 12 ms | -94.4% | 17.83x | 214 ms | 12 ms |
| nav | budget → settings | readyMs | 211 ms | 12 ms | -94.3% | 17.58x | 216 ms | 12 ms |
| nav | settings → accounts | readyMs | 277 ms | 11 ms | -96.0% | 25.18x | 286 ms | 12 ms |
| nav | accounts → transactions | readyMs | 224 ms | 11 ms | -95.1% | 20.36x | 234 ms | 11 ms |
| nav | transactions → accounts | readyMs | 262 ms | 8.0 ms | -96.9% | 32.75x | 270 ms | 8.0 ms |
| nav | accounts → review | readyMs | 227 ms | 10 ms | -95.6% | 22.70x | 233 ms | 11 ms |
| nav | review → accounts | readyMs | 264 ms | 9.0 ms | -96.6% | 29.33x | 266 ms | 9.9 ms |
| nav | accounts → import | readyMs | 156 ms | 10 ms | -93.6% | 15.60x | 168 ms | 12 ms |
| nav | import → accounts | readyMs | 275 ms | 12 ms | -95.6% | 22.92x | 276 ms | 13 ms |
| nav | accounts → rules | readyMs | 167 ms | 11 ms | -93.4% | 15.18x | 167 ms | 11 ms |
| nav | rules → accounts | readyMs | 272 ms | 10 ms | -96.3% | 27.20x | 274 ms | 11 ms |
| nav | accounts → settings | readyMs | 213 ms | 10 ms | -95.3% | 21.30x | 220 ms | 11 ms |
| nav | settings → transactions | readyMs | 233 ms | 11 ms | -95.3% | 21.18x | 235 ms | 11 ms |
| nav | transactions → review | readyMs | 227 ms | 10 ms | -95.6% | 22.70x | 227 ms | 10 ms |
| nav | review → transactions | readyMs | 226 ms | 12 ms | -94.7% | 18.83x | 226 ms | 12 ms |
| nav | transactions → import | readyMs | 152 ms | 4.0 ms | -97.4% | 38.00x | 161 ms | 4.9 ms |
| nav | import → transactions | readyMs | 230 ms | 12 ms | -94.8% | 19.17x | 235 ms | 14 ms |
| nav | transactions → rules | readyMs | 158 ms | 9.0 ms | -94.3% | 17.56x | 160 ms | 11 ms |
| nav | rules → transactions | readyMs | 228 ms | 11 ms | -95.2% | 20.73x | 230 ms | 12 ms |
| nav | transactions → settings | readyMs | 206 ms | 9.0 ms | -95.6% | 22.89x | 207 ms | 9.0 ms |
| nav | settings → review | readyMs | 226 ms | 11 ms | -95.1% | 20.55x | 228 ms | 11 ms |
| nav | review → import | readyMs | 161 ms | 9.0 ms | -94.4% | 17.89x | 162 ms | 9.0 ms |
| nav | import → review | readyMs | 232 ms | 12 ms | -94.8% | 19.33x | 238 ms | 14 ms |
| nav | review → rules | readyMs | 163 ms | 9.0 ms | -94.5% | 18.11x | 171 ms | 9.0 ms |
| nav | rules → review | readyMs | 233 ms | 9.0 ms | -96.1% | 25.89x | 233 ms | 11 ms |
| nav | review → settings | readyMs | 212 ms | 9.0 ms | -95.8% | 23.56x | 214 ms | 9.9 ms |
| nav | settings → import | readyMs | 168 ms | 11 ms | -93.5% | 15.27x | 170 ms | 12 ms |
| nav | import → rules | readyMs | 171 ms | 12 ms | -93.0% | 14.25x | 173 ms | 12 ms |
| nav | rules → import | readyMs | 156 ms | 11 ms | -92.9% | 14.18x | 167 ms | 12 ms |
| nav | import → settings | readyMs | 219 ms | 13 ms | -94.1% | 16.85x | 221 ms | 13 ms |
| nav | settings → rules | readyMs | 168 ms | 11 ms | -93.5% | 15.27x | 170 ms | 12 ms |
| nav | rules → settings | readyMs | 207 ms | 11 ms | -94.7% | 18.82x | 219 ms | 11 ms |
| nav | settings → overview | readyMs | 266 ms | 12 ms | -95.5% | 22.17x | 266 ms | 12 ms |
| interaction | budget-save-amount | shownMs | 344 ms | 4.0 ms | -98.8% | 86.00x | 349 ms | 4.0 ms |
| interaction | budget-save-amount | settledMs | 344 ms | 209 ms | -39.2% | 1.65x | 349 ms | 216 ms |
| interaction | transaction-recategorize | shownMs | 345 ms | 5.0 ms | -98.6% | 69.00x | 349 ms | 5.7 ms |
| interaction | transaction-recategorize | settledMs | 345 ms | 179 ms | -48.1% | 1.93x | 349 ms | 180 ms |
| interaction | rule-add | shownMs | 299 ms | 5.0 ms | -98.3% | 59.80x | 306 ms | 6.0 ms |
| interaction | rule-add | settledMs | 299 ms | 215 ms | -28.1% | 1.39x | 306 ms | 218 ms |
| interaction | review-accept-group | shownMs | 450 ms | 8.0 ms | -98.2% | 56.25x | 467 ms | 9.0 ms |
| interaction | review-accept-group | settledMs | 450 ms | 272 ms | -39.6% | 1.65x | 467 ms | 288 ms |
| interaction | review-mark-transfer | shownMs | 347 ms | 4.0 ms | -98.8% | 86.75x | 351 ms | 4.0 ms |
| interaction | review-mark-transfer | settledMs | 347 ms | 204 ms | -41.2% | 1.70x | 351 ms | 213 ms |
| interaction | settings-add-category | shownMs | 294 ms | 4.0 ms | -98.6% | 73.50x | 296 ms | 5.0 ms |
| interaction | settings-add-category | settledMs | 294 ms | 303 ms | +3.1% | 0.97x | 296 ms | 307 ms |
| interaction | budget-previous-month | settledMs | 205 ms | 160 ms | -22.0% | 1.28x | 217 ms | 164 ms |
| interaction | budget-view-combined | settledMs | 198 ms | 6.0 ms | -97.0% | 33.00x | 202 ms | 6.0 ms |
| interaction | transactions-previous-month | settledMs | 217 ms | 174 ms | -19.8% | 1.25x | 224 ms | 176 ms |
| interaction | accounts-period-all-months | settledMs | 248 ms | 162 ms | -34.7% | 1.53x | 259 ms | 168 ms |
| interaction | accounts-switch-to-eur | settledMs | 247 ms | 157 ms | -36.4% | 1.57x | 253 ms | 164 ms |
| import | 2,000 rows | doneMs | 397 ms | 401 ms | +1.0% | 0.99x | 403 ms | 415 ms |
| import | 2,000 rows | fileBytes | 124.9 KB | 124.9 KB | 0.0% | 1.00x | 124.9 KB | 124.9 KB |
| import | 10,000 rows | doneMs | 729 ms | 726 ms | -0.4% | 1.00x | 731 ms | 738 ms |
| import | 10,000 rows | fileBytes | 626.5 KB | 626.5 KB | 0.0% | 1.00x | 626.5 KB | 626.5 KB |
| auth | log in → Enter Code (/login/mfa) | readyMs | 358 ms | 361 ms | +0.8% | 0.99x | 372 ms | 371 ms |
| auth | verify code → Overview | readyMs | 627 ms | 545 ms | -13.1% | 1.15x | 632 ms | 586 ms |
| auth | log in → Set Up Authenticator (/login/mfa/setup) | readyMs | 358 ms | 362 ms | +1.1% | 0.99x | 362 ms | 366 ms |
| db | action: budget-save-amount | pgMs | 2.8 ms | 2.1 ms | -27.3% | 1.38x | 2.9 ms | 3.2 ms |
| db | action: transaction-recategorize | pgMs | 2.4 ms | 0.9 ms | -62.3% | 2.65x | 2.8 ms | 1.1 ms |
| db | action: rule-add | pgMs | 2.2 ms | 1.2 ms | -47.6% | 1.91x | 3.0 ms | 1.2 ms |
| db | action: review-accept-group | pgMs | 9.0 ms | 17 ms | +92.2% | 0.52x | 9.8 ms | 24 ms |
| db | action: review-mark-transfer | pgMs | 5.3 ms | 9.7 ms | +84.2% | 0.54x | 5.6 ms | 12 ms |
| db | action: settings-add-category | pgMs | 1.8 ms | 1.0 ms | -45.8% | 1.85x | 2.3 ms | 1.0 ms |
| db | action: budget-previous-month | pgMs | 1.2 ms | 1.2 ms | -4.1% | 1.04x | 2.0 ms | 1.4 ms |
| db | action: budget-view-combined | pgMs | 1.1 ms | 0.0 ms | -100.0% | – | 1.9 ms | 0.0 ms |
| db | action: transactions-previous-month | pgMs | 1.3 ms | 0.7 ms | -42.8% | 1.75x | 1.5 ms | 1.4 ms |
| db | action: accounts-period-all-months | pgMs | 1.9 ms | 1.2 ms | -35.9% | 1.56x | 2.1 ms | 2.5 ms |
| db | action: accounts-switch-to-eur | pgMs | 1.7 ms | 1.0 ms | -41.7% | 1.72x | 1.9 ms | 2.0 ms |
| db | import: 2,000 rows | pgMs | 38 ms | 38 ms | -1.9% | 1.02x | 39 ms | 38 ms |
| db | import: 10,000 rows | pgMs | 184 ms | 176 ms | -4.4% | 1.05x | 185 ms | 178 ms |
| db | page: login | pgMs | 0.0 ms | 0.0 ms | – | – | 0.0 ms | 0.0 ms |
| db | page: overview | pgMs | 3.0 ms | 4.0 ms | +30.8% | 0.76x | 3.2 ms | 5.0 ms |
| db | page: budget-us | pgMs | 1.9 ms | 1.0 ms | -49.8% | 1.99x | 1.9 ms | 1.4 ms |
| db | page: budget-germany | pgMs | 1.9 ms | 1.7 ms | -12.3% | 1.14x | 2.4 ms | 2.4 ms |
| db | page: budget-combined | pgMs | 1.7 ms | 1.9 ms | +17.5% | 0.85x | 2.0 ms | 2.4 ms |
| db | page: accounts-usd-card | pgMs | 2.3 ms | 1.1 ms | -51.5% | 2.06x | 2.4 ms | 1.5 ms |
| db | page: accounts-eur-girokonto | pgMs | 1.5 ms | 0.7 ms | -54.4% | 2.19x | 1.6 ms | 0.8 ms |
| db | page: accounts-usd-card-all-months | pgMs | 2.2 ms | 1.2 ms | -46.9% | 1.88x | 2.3 ms | 1.5 ms |
| db | page: transactions | pgMs | 1.4 ms | 0.6 ms | -57.5% | 2.35x | 1.5 ms | 0.6 ms |
| db | page: transactions-last-month | pgMs | 1.8 ms | 0.8 ms | -58.3% | 2.40x | 2.8 ms | 0.8 ms |
| db | page: review | pgMs | 3.8 ms | 8.1 ms | +115.0% | 0.47x | 3.9 ms | 9.3 ms |
| db | page: review-no-merchant | pgMs | 3.8 ms | 7.0 ms | +84.4% | 0.54x | 3.9 ms | 8.2 ms |
| db | page: review-transfers | pgMs | 3.9 ms | 6.8 ms | +76.1% | 0.57x | 4.1 ms | 7.2 ms |
| db | page: review-duplicates | pgMs | 4.0 ms | 7.8 ms | +94.0% | 0.52x | 4.1 ms | 8.9 ms |
| db | page: import | pgMs | 0.7 ms | 0.1 ms | -81.7% | 5.48x | 0.7 ms | 0.1 ms |
| db | page: rules | pgMs | 0.7 ms | 0.2 ms | -67.8% | 3.10x | 0.8 ms | 0.3 ms |
| db | page: settings | pgMs | 0.6 ms | 0.2 ms | -74.3% | 3.89x | 0.7 ms | 0.2 ms |
| build | next build | wallMs | 6,257 ms | 5,854 ms | -6.4% | 1.07x | 6,257 ms | 5,854 ms |
| build | client JS in .next/static | uncompressedBytes | 1,213.3 KB | 1,240.3 KB | +2.2% | 0.98x | 1,213.3 KB | 1,240.3 KB |
| build | npm run test | wallMs | 8,887 ms | 10,186 ms | +14.6% | 0.87x | 8,887 ms | 10,186 ms |
| build | npm run typecheck | wallMs | 2,317 ms | 2,656 ms | +14.6% | 0.87x | 2,317 ms | 2,656 ms |
| build | npm run lint | wallMs | 3,043 ms | 915 ms | -69.9% | 3.32x | 3,043 ms | 915 ms |
| seed | seed at scale 1 | wallMs | 14,356 ms | 14,139 ms | -1.5% | 1.02x | 14,356 ms | 14,139 ms |
