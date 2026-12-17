# q-base-lat20 against q-main-lat20

- Before: q-main-lat20, scale 1, commit 2389ae639813f95d4e8feab3a7e1b4079d94c67b, 2026-12-15T19:15:08.085Z
- After: q-base-lat20, scale 1, commit 11b5894396b274197bb85897058d918913420b26, 2026-12-15T19:23:18.080Z
- Delta is the change in the median; speed-up is the before median over the after median, so above 1x is better.

| Section | Name | Metric | Before median | After median | Delta | Speed-up | Before p95 | After p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| page | login (cold) | ttfbMs | 2.0 ms | 2.0 ms | 0.0% | 1.00x | 2.0 ms | 2.0 ms |
| page | login (cold) | dclMs | 17 ms | 17 ms | 0.0% | 1.00x | 17 ms | 18 ms |
| page | login (cold) | loadMs | 33 ms | 33 ms | 0.0% | 1.00x | 34 ms | 34 ms |
| page | login (cold) | readyMs | 39 ms | 40 ms | +2.6% | 0.97x | 41 ms | 40 ms |
| page | login (cold) | transferBytes | 345.7 KB | 345.8 KB | +0.0% | 1.00x | 345.7 KB | 345.8 KB |
| page | login (cold) | jsBytes | 215.2 KB | 215.2 KB | +0.0% | 1.00x | 215.2 KB | 215.2 KB |
| page | overview (cold) | ttfbMs | 148 ms | 241 ms | +62.8% | 0.61x | 149 ms | 248 ms |
| page | overview (cold) | dclMs | 169 ms | 267 ms | +58.0% | 0.63x | 170 ms | 275 ms |
| page | overview (cold) | loadMs | 197 ms | 295 ms | +49.7% | 0.67x | 198 ms | 304 ms |
| page | overview (cold) | readyMs | 176 ms | 274 ms | +55.7% | 0.64x | 177 ms | 282 ms |
| page | overview (cold) | transferBytes | 391.3 KB | 391.4 KB | +0.0% | 1.00x | 391.3 KB | 391.4 KB |
| page | overview (cold) | jsBytes | 251.2 KB | 251.2 KB | +0.0% | 1.00x | 251.2 KB | 251.2 KB |
| page | budget-us (cold) | ttfbMs | 147 ms | 194 ms | +32.0% | 0.76x | 148 ms | 196 ms |
| page | budget-us (cold) | dclMs | 168 ms | 219 ms | +30.4% | 0.77x | 169 ms | 220 ms |
| page | budget-us (cold) | loadMs | 196 ms | 249 ms | +27.0% | 0.79x | 197 ms | 250 ms |
| page | budget-us (cold) | readyMs | 175 ms | 227 ms | +29.7% | 0.77x | 176 ms | 228 ms |
| page | budget-us (cold) | transferBytes | 394.1 KB | 394.3 KB | +0.0% | 1.00x | 394.1 KB | 394.3 KB |
| page | budget-us (cold) | jsBytes | 254.7 KB | 254.8 KB | +0.0% | 1.00x | 254.7 KB | 254.8 KB |
| page | budget-germany (cold) | ttfbMs | 146 ms | 193 ms | +32.2% | 0.76x | 147 ms | 194 ms |
| page | budget-germany (cold) | dclMs | 168 ms | 218 ms | +29.8% | 0.77x | 169 ms | 220 ms |
| page | budget-germany (cold) | loadMs | 196 ms | 247 ms | +26.0% | 0.79x | 197 ms | 248 ms |
| page | budget-germany (cold) | readyMs | 175 ms | 225 ms | +28.6% | 0.78x | 176 ms | 227 ms |
| page | budget-germany (cold) | transferBytes | 393.1 KB | 393.3 KB | +0.0% | 1.00x | 393.1 KB | 393.3 KB |
| page | budget-germany (cold) | jsBytes | 254.7 KB | 254.8 KB | +0.0% | 1.00x | 254.7 KB | 254.8 KB |
| page | budget-combined (cold) | ttfbMs | 146 ms | 193 ms | +32.2% | 0.76x | 147 ms | 195 ms |
| page | budget-combined (cold) | dclMs | 167 ms | 218 ms | +30.5% | 0.77x | 170 ms | 220 ms |
| page | budget-combined (cold) | loadMs | 195 ms | 247 ms | +26.7% | 0.79x | 198 ms | 248 ms |
| page | budget-combined (cold) | readyMs | 174 ms | 225 ms | +29.3% | 0.77x | 176 ms | 227 ms |
| page | budget-combined (cold) | transferBytes | 393.6 KB | 393.8 KB | +0.0% | 1.00x | 393.6 KB | 393.8 KB |
| page | budget-combined (cold) | jsBytes | 254.7 KB | 254.8 KB | +0.0% | 1.00x | 254.7 KB | 254.8 KB |
| page | accounts-usd-card (cold) | ttfbMs | 197 ms | 247 ms | +25.4% | 0.80x | 199 ms | 251 ms |
| page | accounts-usd-card (cold) | dclMs | 221 ms | 278 ms | +25.8% | 0.79x | 226 ms | 280 ms |
| page | accounts-usd-card (cold) | loadMs | 254 ms | 312 ms | +22.8% | 0.81x | 259 ms | 314 ms |
| page | accounts-usd-card (cold) | readyMs | 231 ms | 289 ms | +25.1% | 0.80x | 236 ms | 291 ms |
| page | accounts-usd-card (cold) | transferBytes | 404.3 KB | 407.2 KB | +0.7% | 0.99x | 404.3 KB | 407.2 KB |
| page | accounts-usd-card (cold) | jsBytes | 252.2 KB | 254.6 KB | +1.0% | 0.99x | 252.2 KB | 254.6 KB |
| page | accounts-eur-girokonto (cold) | ttfbMs | 193 ms | 243 ms | +25.9% | 0.79x | 195 ms | 244 ms |
| page | accounts-eur-girokonto (cold) | dclMs | 219 ms | 272 ms | +24.2% | 0.81x | 222 ms | 274 ms |
| page | accounts-eur-girokonto (cold) | loadMs | 248 ms | 303 ms | +22.2% | 0.82x | 251 ms | 305 ms |
| page | accounts-eur-girokonto (cold) | readyMs | 227 ms | 280 ms | +23.3% | 0.81x | 229 ms | 282 ms |
| page | accounts-eur-girokonto (cold) | transferBytes | 393.6 KB | 396.2 KB | +0.7% | 0.99x | 393.6 KB | 396.2 KB |
| page | accounts-eur-girokonto (cold) | jsBytes | 252.2 KB | 254.6 KB | +1.0% | 0.99x | 252.2 KB | 254.6 KB |
| page | accounts-usd-card-all-months (cold) | ttfbMs | 196 ms | 244 ms | +24.5% | 0.80x | 198 ms | 246 ms |
| page | accounts-usd-card-all-months (cold) | dclMs | 221 ms | 273 ms | +23.5% | 0.81x | 224 ms | 275 ms |
| page | accounts-usd-card-all-months (cold) | loadMs | 254 ms | 307 ms | +20.9% | 0.83x | 256 ms | 309 ms |
| page | accounts-usd-card-all-months (cold) | readyMs | 231 ms | 284 ms | +22.9% | 0.81x | 233 ms | 286 ms |
| page | accounts-usd-card-all-months (cold) | transferBytes | 404.3 KB | 407.2 KB | +0.7% | 0.99x | 404.3 KB | 407.2 KB |
| page | accounts-usd-card-all-months (cold) | jsBytes | 252.2 KB | 254.6 KB | +1.0% | 0.99x | 252.2 KB | 254.6 KB |
| page | transactions (cold) | ttfbMs | 149 ms | 199 ms | +33.6% | 0.75x | 152 ms | 200 ms |
| page | transactions (cold) | dclMs | 170 ms | 222 ms | +30.6% | 0.77x | 173 ms | 225 ms |
| page | transactions (cold) | loadMs | 209 ms | 261 ms | +24.9% | 0.80x | 211 ms | 263 ms |
| page | transactions (cold) | readyMs | 185 ms | 236 ms | +27.6% | 0.78x | 188 ms | 239 ms |
| page | transactions (cold) | transferBytes | 404.5 KB | 404.7 KB | +0.0% | 1.00x | 404.5 KB | 404.7 KB |
| page | transactions (cold) | jsBytes | 257.2 KB | 257.3 KB | +0.0% | 1.00x | 257.2 KB | 257.3 KB |
| page | transactions-last-month (cold) | ttfbMs | 152 ms | 198 ms | +30.3% | 0.77x | 153 ms | 202 ms |
| page | transactions-last-month (cold) | dclMs | 173 ms | 222 ms | +28.3% | 0.78x | 174 ms | 227 ms |
| page | transactions-last-month (cold) | loadMs | 216 ms | 266 ms | +23.1% | 0.81x | 218 ms | 271 ms |
| page | transactions-last-month (cold) | readyMs | 191 ms | 241 ms | +26.2% | 0.79x | 193 ms | 246 ms |
| page | transactions-last-month (cold) | transferBytes | 410.4 KB | 410.5 KB | +0.0% | 1.00x | 410.4 KB | 410.5 KB |
| page | transactions-last-month (cold) | jsBytes | 257.2 KB | 257.3 KB | +0.0% | 1.00x | 257.2 KB | 257.3 KB |
| page | review (cold) | ttfbMs | 153 ms | 202 ms | +32.0% | 0.76x | 154 ms | 204 ms |
| page | review (cold) | dclMs | 173 ms | 225 ms | +30.1% | 0.77x | 176 ms | 227 ms |
| page | review (cold) | loadMs | 209 ms | 261 ms | +24.9% | 0.80x | 212 ms | 263 ms |
| page | review (cold) | readyMs | 186 ms | 238 ms | +28.0% | 0.78x | 189 ms | 240 ms |
| page | review (cold) | transferBytes | 422.0 KB | 422.2 KB | +0.0% | 1.00x | 422.0 KB | 422.2 KB |
| page | review (cold) | jsBytes | 264.3 KB | 264.4 KB | +0.0% | 1.00x | 264.3 KB | 264.4 KB |
| page | review-no-merchant (cold) | ttfbMs | 150 ms | 198 ms | +32.0% | 0.76x | 152 ms | 201 ms |
| page | review-no-merchant (cold) | dclMs | 171 ms | 221 ms | +29.2% | 0.77x | 173 ms | 225 ms |
| page | review-no-merchant (cold) | loadMs | 202 ms | 253 ms | +25.2% | 0.80x | 204 ms | 257 ms |
| page | review-no-merchant (cold) | readyMs | 180 ms | 230 ms | +27.8% | 0.78x | 182 ms | 235 ms |
| page | review-no-merchant (cold) | transferBytes | 403.5 KB | 403.7 KB | +0.0% | 1.00x | 403.5 KB | 403.7 KB |
| page | review-no-merchant (cold) | jsBytes | 264.3 KB | 264.4 KB | +0.0% | 1.00x | 264.3 KB | 264.4 KB |
| page | review-transfers (cold) | ttfbMs | 150 ms | 199 ms | +32.7% | 0.75x | 151 ms | 200 ms |
| page | review-transfers (cold) | dclMs | 172 ms | 223 ms | +29.7% | 0.77x | 173 ms | 224 ms |
| page | review-transfers (cold) | loadMs | 202 ms | 253 ms | +25.2% | 0.80x | 202 ms | 254 ms |
| page | review-transfers (cold) | readyMs | 180 ms | 231 ms | +28.3% | 0.78x | 181 ms | 232 ms |
| page | review-transfers (cold) | transferBytes | 403.7 KB | 403.9 KB | +0.0% | 1.00x | 403.7 KB | 403.9 KB |
| page | review-transfers (cold) | jsBytes | 264.3 KB | 264.4 KB | +0.0% | 1.00x | 264.3 KB | 264.4 KB |
| page | review-duplicates (cold) | ttfbMs | 150 ms | 198 ms | +32.0% | 0.76x | 151 ms | 199 ms |
| page | review-duplicates (cold) | dclMs | 171 ms | 221 ms | +29.2% | 0.77x | 172 ms | 223 ms |
| page | review-duplicates (cold) | loadMs | 197 ms | 248 ms | +25.9% | 0.79x | 199 ms | 250 ms |
| page | review-duplicates (cold) | readyMs | 177 ms | 228 ms | +28.8% | 0.78x | 178 ms | 229 ms |
| page | review-duplicates (cold) | transferBytes | 402.3 KB | 402.4 KB | +0.0% | 1.00x | 402.3 KB | 402.4 KB |
| page | review-duplicates (cold) | jsBytes | 264.3 KB | 264.4 KB | +0.0% | 1.00x | 264.3 KB | 264.4 KB |
| page | import (cold) | ttfbMs | 97 ms | 143 ms | +47.4% | 0.68x | 100 ms | 146 ms |
| page | import (cold) | dclMs | 117 ms | 166 ms | +41.9% | 0.70x | 119 ms | 169 ms |
| page | import (cold) | loadMs | 142 ms | 192 ms | +35.2% | 0.74x | 143 ms | 194 ms |
| page | import (cold) | readyMs | 122 ms | 171 ms | +40.2% | 0.71x | 124 ms | 174 ms |
| page | import (cold) | transferBytes | 387.6 KB | 387.9 KB | +0.1% | 1.00x | 387.6 KB | 387.9 KB |
| page | import (cold) | jsBytes | 251.7 KB | 251.9 KB | +0.1% | 1.00x | 251.7 KB | 251.9 KB |
| page | rules (cold) | ttfbMs | 146 ms | 147 ms | +0.7% | 0.99x | 146 ms | 148 ms |
| page | rules (cold) | dclMs | 168 ms | 169 ms | +0.6% | 0.99x | 170 ms | 170 ms |
| page | rules (cold) | loadMs | 197 ms | 198 ms | +0.5% | 0.99x | 200 ms | 199 ms |
| page | rules (cold) | readyMs | 175 ms | 177 ms | +1.1% | 0.99x | 178 ms | 178 ms |
| page | rules (cold) | transferBytes | 397.6 KB | 397.7 KB | +0.0% | 1.00x | 397.6 KB | 397.7 KB |
| page | rules (cold) | jsBytes | 258.2 KB | 258.3 KB | +0.0% | 1.00x | 258.2 KB | 258.3 KB |
| page | settings (cold) | ttfbMs | 145 ms | 146 ms | +0.7% | 0.99x | 147 ms | 148 ms |
| page | settings (cold) | dclMs | 167 ms | 169 ms | +1.2% | 0.99x | 170 ms | 170 ms |
| page | settings (cold) | loadMs | 195 ms | 197 ms | +1.0% | 0.99x | 198 ms | 197 ms |
| page | settings (cold) | readyMs | 174 ms | 176 ms | +1.1% | 0.99x | 177 ms | 176 ms |
| page | settings (cold) | transferBytes | 390.7 KB | 392.2 KB | +0.4% | 1.00x | 390.7 KB | 392.2 KB |
| page | settings (cold) | jsBytes | 252.6 KB | 253.8 KB | +0.5% | 1.00x | 252.6 KB | 253.8 KB |
| page | login (warm) | ttfbMs | 1.0 ms | 1.0 ms | 0.0% | 1.00x | 1.0 ms | 1.0 ms |
| page | login (warm) | dclMs | 5.0 ms | 5.0 ms | 0.0% | 1.00x | 5.0 ms | 5.0 ms |
| page | login (warm) | loadMs | 8.0 ms | 8.0 ms | 0.0% | 1.00x | 9.0 ms | 9.0 ms |
| page | login (warm) | readyMs | 9.0 ms | 11 ms | +22.2% | 0.82x | 15 ms | 14 ms |
| page | login (warm) | transferBytes | 117.4 KB | 117.4 KB | 0.0% | 1.00x | 117.4 KB | 117.4 KB |
| page | login (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | overview (warm) | ttfbMs | 146 ms | 241 ms | +65.1% | 0.61x | 149 ms | 245 ms |
| page | overview (warm) | dclMs | 157 ms | 252 ms | +60.5% | 0.62x | 163 ms | 257 ms |
| page | overview (warm) | loadMs | 166 ms | 268 ms | +61.4% | 0.62x | 168 ms | 273 ms |
| page | overview (warm) | readyMs | 162 ms | 266 ms | +64.2% | 0.61x | 165 ms | 271 ms |
| page | overview (warm) | transferBytes | 127.2 KB | 127.2 KB | +0.0% | 1.00x | 136.8 KB | 127.2 KB |
| page | overview (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-us (warm) | ttfbMs | 144 ms | 194 ms | +34.7% | 0.74x | 149 ms | 195 ms |
| page | budget-us (warm) | dclMs | 153 ms | 206 ms | +34.6% | 0.74x | 161 ms | 209 ms |
| page | budget-us (warm) | loadMs | 164 ms | 219 ms | +33.5% | 0.75x | 171 ms | 221 ms |
| page | budget-us (warm) | readyMs | 163 ms | 216 ms | +32.5% | 0.75x | 166 ms | 218 ms |
| page | budget-us (warm) | transferBytes | 126.5 KB | 126.5 KB | +0.0% | 1.00x | 140.2 KB | 140.3 KB |
| page | budget-us (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-germany (warm) | ttfbMs | 144 ms | 193 ms | +34.0% | 0.75x | 147 ms | 196 ms |
| page | budget-germany (warm) | dclMs | 153 ms | 206 ms | +34.6% | 0.74x | 157 ms | 211 ms |
| page | budget-germany (warm) | loadMs | 165 ms | 221 ms | +33.9% | 0.75x | 169 ms | 227 ms |
| page | budget-germany (warm) | readyMs | 163 ms | 217 ms | +33.1% | 0.75x | 167 ms | 224 ms |
| page | budget-germany (warm) | transferBytes | 125.5 KB | 125.5 KB | +0.0% | 1.00x | 135.1 KB | 135.2 KB |
| page | budget-germany (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-combined (warm) | ttfbMs | 144 ms | 194 ms | +34.7% | 0.74x | 148 ms | 197 ms |
| page | budget-combined (warm) | dclMs | 155 ms | 206 ms | +32.9% | 0.75x | 161 ms | 210 ms |
| page | budget-combined (warm) | loadMs | 165 ms | 219 ms | +32.7% | 0.75x | 168 ms | 225 ms |
| page | budget-combined (warm) | readyMs | 162 ms | 217 ms | +34.0% | 0.75x | 165 ms | 223 ms |
| page | budget-combined (warm) | transferBytes | 126.0 KB | 126.0 KB | +0.0% | 1.00x | 135.6 KB | 135.7 KB |
| page | budget-combined (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-usd-card (warm) | ttfbMs | 197 ms | 247 ms | +25.4% | 0.80x | 199 ms | 250 ms |
| page | accounts-usd-card (warm) | dclMs | 207 ms | 259 ms | +25.1% | 0.80x | 214 ms | 266 ms |
| page | accounts-usd-card (warm) | loadMs | 222 ms | 281 ms | +26.6% | 0.79x | 230 ms | 288 ms |
| page | accounts-usd-card (warm) | readyMs | 220 ms | 277 ms | +25.9% | 0.79x | 228 ms | 285 ms |
| page | accounts-usd-card (warm) | transferBytes | 139.2 KB | 139.7 KB | +0.3% | 1.00x | 152.9 KB | 149.3 KB |
| page | accounts-usd-card (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-eur-girokonto (warm) | ttfbMs | 195 ms | 243 ms | +24.6% | 0.80x | 195 ms | 248 ms |
| page | accounts-eur-girokonto (warm) | dclMs | 206 ms | 260 ms | +26.2% | 0.79x | 213 ms | 261 ms |
| page | accounts-eur-girokonto (warm) | loadMs | 218 ms | 277 ms | +27.1% | 0.79x | 227 ms | 281 ms |
| page | accounts-eur-girokonto (warm) | readyMs | 216 ms | 275 ms | +27.3% | 0.79x | 224 ms | 277 ms |
| page | accounts-eur-girokonto (warm) | transferBytes | 128.5 KB | 128.6 KB | +0.1% | 1.00x | 142.2 KB | 142.4 KB |
| page | accounts-eur-girokonto (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-usd-card-all-months (warm) | ttfbMs | 196 ms | 245 ms | +25.0% | 0.80x | 198 ms | 250 ms |
| page | accounts-usd-card-all-months (warm) | dclMs | 208 ms | 260 ms | +25.0% | 0.80x | 213 ms | 266 ms |
| page | accounts-usd-card-all-months (warm) | loadMs | 225 ms | 280 ms | +24.4% | 0.80x | 230 ms | 288 ms |
| page | accounts-usd-card-all-months (warm) | readyMs | 223 ms | 278 ms | +24.7% | 0.80x | 228 ms | 286 ms |
| page | accounts-usd-card-all-months (warm) | transferBytes | 139.3 KB | 139.7 KB | +0.3% | 1.00x | 148.8 KB | 153.4 KB |
| page | accounts-usd-card-all-months (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | transactions (warm) | ttfbMs | 147 ms | 196 ms | +33.3% | 0.75x | 149 ms | 197 ms |
| page | transactions (warm) | dclMs | 157 ms | 210 ms | +33.8% | 0.75x | 175 ms | 219 ms |
| page | transactions (warm) | loadMs | 179 ms | 233 ms | +30.2% | 0.77x | 185 ms | 235 ms |
| page | transactions (warm) | readyMs | 175 ms | 230 ms | +31.4% | 0.76x | 179 ms | 232 ms |
| page | transactions (warm) | transferBytes | 134.4 KB | 134.4 KB | -0.0% | 1.00x | 148.1 KB | 144.0 KB |
| page | transactions (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | transactions-last-month (warm) | ttfbMs | 151 ms | 196 ms | +29.8% | 0.77x | 153 ms | 198 ms |
| page | transactions-last-month (warm) | dclMs | 164 ms | 211 ms | +28.7% | 0.78x | 175 ms | 232 ms |
| page | transactions-last-month (warm) | loadMs | 191 ms | 241 ms | +26.2% | 0.79x | 193 ms | 244 ms |
| page | transactions-last-month (warm) | readyMs | 188 ms | 236 ms | +25.5% | 0.80x | 190 ms | 240 ms |
| page | transactions-last-month (warm) | transferBytes | 140.2 KB | 140.2 KB | +0.0% | 1.00x | 149.8 KB | 154.0 KB |
| page | transactions-last-month (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review (warm) | ttfbMs | 151 ms | 200 ms | +32.5% | 0.76x | 153 ms | 205 ms |
| page | review (warm) | dclMs | 163 ms | 215 ms | +31.9% | 0.76x | 174 ms | 228 ms |
| page | review (warm) | loadMs | 179 ms | 234 ms | +30.7% | 0.76x | 183 ms | 237 ms |
| page | review (warm) | readyMs | 176 ms | 228 ms | +29.5% | 0.77x | 180 ms | 233 ms |
| page | review (warm) | transferBytes | 144.8 KB | 144.8 KB | -0.0% | 1.00x | 158.5 KB | 154.5 KB |
| page | review (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-no-merchant (warm) | ttfbMs | 148 ms | 198 ms | +33.8% | 0.75x | 151 ms | 201 ms |
| page | review-no-merchant (warm) | dclMs | 157 ms | 208 ms | +32.5% | 0.75x | 163 ms | 215 ms |
| page | review-no-merchant (warm) | loadMs | 170 ms | 222 ms | +30.6% | 0.77x | 176 ms | 228 ms |
| page | review-no-merchant (warm) | readyMs | 169 ms | 220 ms | +30.2% | 0.77x | 174 ms | 225 ms |
| page | review-no-merchant (warm) | transferBytes | 126.3 KB | 126.3 KB | 0.0% | 1.00x | 140.0 KB | 126.3 KB |
| page | review-no-merchant (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-transfers (warm) | ttfbMs | 149 ms | 199 ms | +33.6% | 0.75x | 152 ms | 202 ms |
| page | review-transfers (warm) | dclMs | 159 ms | 211 ms | +32.7% | 0.75x | 164 ms | 213 ms |
| page | review-transfers (warm) | loadMs | 171 ms | 222 ms | +29.8% | 0.77x | 172 ms | 226 ms |
| page | review-transfers (warm) | readyMs | 169 ms | 221 ms | +30.8% | 0.76x | 171 ms | 225 ms |
| page | review-transfers (warm) | transferBytes | 126.5 KB | 126.5 KB | 0.0% | 1.00x | 136.1 KB | 136.2 KB |
| page | review-transfers (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-duplicates (warm) | ttfbMs | 148 ms | 198 ms | +33.8% | 0.75x | 150 ms | 201 ms |
| page | review-duplicates (warm) | dclMs | 157 ms | 209 ms | +33.1% | 0.75x | 159 ms | 215 ms |
| page | review-duplicates (warm) | loadMs | 165 ms | 220 ms | +33.3% | 0.75x | 168 ms | 224 ms |
| page | review-duplicates (warm) | readyMs | 164 ms | 219 ms | +33.5% | 0.75x | 167 ms | 223 ms |
| page | review-duplicates (warm) | transferBytes | 125.1 KB | 125.1 KB | +0.0% | 1.00x | 134.7 KB | 138.9 KB |
| page | review-duplicates (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | import (warm) | ttfbMs | 96 ms | 142 ms | +47.9% | 0.68x | 99 ms | 145 ms |
| page | import (warm) | dclMs | 103 ms | 152 ms | +47.6% | 0.68x | 106 ms | 156 ms |
| page | import (warm) | loadMs | 111 ms | 162 ms | +45.9% | 0.69x | 114 ms | 166 ms |
| page | import (warm) | readyMs | 110 ms | 161 ms | +46.4% | 0.68x | 113 ms | 165 ms |
| page | import (warm) | transferBytes | 123.0 KB | 123.1 KB | +0.1% | 1.00x | 132.6 KB | 136.9 KB |
| page | import (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | rules (warm) | ttfbMs | 145 ms | 146 ms | +0.7% | 0.99x | 147 ms | 147 ms |
| page | rules (warm) | dclMs | 154 ms | 155 ms | +0.6% | 0.99x | 156 ms | 158 ms |
| page | rules (warm) | loadMs | 167 ms | 167 ms | 0.0% | 1.00x | 168 ms | 170 ms |
| page | rules (warm) | readyMs | 165 ms | 166 ms | +0.6% | 0.99x | 166 ms | 169 ms |
| page | rules (warm) | transferBytes | 126.5 KB | 126.5 KB | -0.0% | 1.00x | 140.2 KB | 140.3 KB |
| page | rules (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | settings (warm) | ttfbMs | 144 ms | 144 ms | 0.0% | 1.00x | 147 ms | 146 ms |
| page | settings (warm) | dclMs | 153 ms | 154 ms | +0.7% | 0.99x | 157 ms | 157 ms |
| page | settings (warm) | loadMs | 164 ms | 166 ms | +1.2% | 0.99x | 167 ms | 167 ms |
| page | settings (warm) | readyMs | 163 ms | 163 ms | 0.0% | 1.00x | 164 ms | 165 ms |
| page | settings (warm) | transferBytes | 125.2 KB | 125.4 KB | +0.1% | 1.00x | 134.8 KB | 139.2 KB |
| page | settings (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| first-hit | login | ttfbMs | 6.0 ms | 5.0 ms | -16.7% | 1.20x | 6.0 ms | 5.0 ms |
| first-hit | login | dclMs | 27 ms | 27 ms | 0.0% | 1.00x | 27 ms | 27 ms |
| first-hit | login | loadMs | 46 ms | 45 ms | -2.2% | 1.02x | 46 ms | 45 ms |
| first-hit | login | readyMs | 110 ms | 103 ms | -6.4% | 1.07x | 110 ms | 103 ms |
| first-hit | login | transferBytes | 345.7 KB | 345.8 KB | +0.0% | 1.00x | 345.7 KB | 345.8 KB |
| first-hit | login | jsBytes | 215.2 KB | 215.2 KB | +0.0% | 1.00x | 215.2 KB | 215.2 KB |
| first-hit | overview | ttfbMs | 157 ms | 250 ms | +59.2% | 0.63x | 157 ms | 250 ms |
| first-hit | overview | dclMs | 183 ms | 278 ms | +51.9% | 0.66x | 183 ms | 278 ms |
| first-hit | overview | loadMs | 209 ms | 305 ms | +45.9% | 0.69x | 209 ms | 305 ms |
| first-hit | overview | readyMs | 189 ms | 284 ms | +50.3% | 0.67x | 189 ms | 284 ms |
| first-hit | overview | transferBytes | 391.3 KB | 391.4 KB | +0.0% | 1.00x | 391.3 KB | 391.4 KB |
| first-hit | overview | jsBytes | 251.2 KB | 251.2 KB | +0.0% | 1.00x | 251.2 KB | 251.2 KB |
| first-hit | budget-us | ttfbMs | 154 ms | 206 ms | +33.8% | 0.75x | 154 ms | 206 ms |
| first-hit | budget-us | dclMs | 172 ms | 228 ms | +32.6% | 0.75x | 172 ms | 228 ms |
| first-hit | budget-us | loadMs | 201 ms | 257 ms | +27.9% | 0.78x | 201 ms | 257 ms |
| first-hit | budget-us | readyMs | 181 ms | 235 ms | +29.8% | 0.77x | 181 ms | 235 ms |
| first-hit | budget-us | transferBytes | 394.1 KB | 394.3 KB | +0.0% | 1.00x | 394.1 KB | 394.3 KB |
| first-hit | budget-us | jsBytes | 254.7 KB | 254.8 KB | +0.0% | 1.00x | 254.7 KB | 254.8 KB |
| first-hit | budget-germany | ttfbMs | 154 ms | 201 ms | +30.5% | 0.77x | 154 ms | 201 ms |
| first-hit | budget-germany | dclMs | 176 ms | 224 ms | +27.3% | 0.79x | 176 ms | 224 ms |
| first-hit | budget-germany | loadMs | 204 ms | 253 ms | +24.0% | 0.81x | 204 ms | 253 ms |
| first-hit | budget-germany | readyMs | 183 ms | 231 ms | +26.2% | 0.79x | 183 ms | 231 ms |
| first-hit | budget-germany | transferBytes | 393.1 KB | 393.3 KB | +0.0% | 1.00x | 393.1 KB | 393.3 KB |
| first-hit | budget-germany | jsBytes | 254.7 KB | 254.8 KB | +0.0% | 1.00x | 254.7 KB | 254.8 KB |
| first-hit | budget-combined | ttfbMs | 148 ms | 201 ms | +35.8% | 0.74x | 148 ms | 201 ms |
| first-hit | budget-combined | dclMs | 170 ms | 224 ms | +31.8% | 0.76x | 170 ms | 224 ms |
| first-hit | budget-combined | loadMs | 197 ms | 252 ms | +27.9% | 0.78x | 197 ms | 252 ms |
| first-hit | budget-combined | readyMs | 176 ms | 231 ms | +31.3% | 0.76x | 176 ms | 231 ms |
| first-hit | budget-combined | transferBytes | 393.6 KB | 393.8 KB | +0.0% | 1.00x | 393.6 KB | 393.8 KB |
| first-hit | budget-combined | jsBytes | 254.7 KB | 254.8 KB | +0.0% | 1.00x | 254.7 KB | 254.8 KB |
| first-hit | accounts-usd-card | ttfbMs | 208 ms | 261 ms | +25.5% | 0.80x | 208 ms | 261 ms |
| first-hit | accounts-usd-card | dclMs | 231 ms | 287 ms | +24.2% | 0.80x | 231 ms | 287 ms |
| first-hit | accounts-usd-card | loadMs | 263 ms | 320 ms | +21.7% | 0.82x | 263 ms | 320 ms |
| first-hit | accounts-usd-card | readyMs | 241 ms | 298 ms | +23.7% | 0.81x | 241 ms | 298 ms |
| first-hit | accounts-usd-card | transferBytes | 404.3 KB | 407.2 KB | +0.7% | 0.99x | 404.3 KB | 407.2 KB |
| first-hit | accounts-usd-card | jsBytes | 252.2 KB | 254.6 KB | +1.0% | 0.99x | 252.2 KB | 254.6 KB |
| first-hit | accounts-eur-girokonto | ttfbMs | 198 ms | 248 ms | +25.3% | 0.80x | 198 ms | 248 ms |
| first-hit | accounts-eur-girokonto | dclMs | 222 ms | 279 ms | +25.7% | 0.80x | 222 ms | 279 ms |
| first-hit | accounts-eur-girokonto | loadMs | 250 ms | 308 ms | +23.2% | 0.81x | 250 ms | 308 ms |
| first-hit | accounts-eur-girokonto | readyMs | 229 ms | 286 ms | +24.9% | 0.80x | 229 ms | 286 ms |
| first-hit | accounts-eur-girokonto | transferBytes | 393.6 KB | 396.2 KB | +0.7% | 0.99x | 393.6 KB | 396.2 KB |
| first-hit | accounts-eur-girokonto | jsBytes | 252.2 KB | 254.6 KB | +1.0% | 0.99x | 252.2 KB | 254.6 KB |
| first-hit | accounts-usd-card-all-months | ttfbMs | 200 ms | 251 ms | +25.5% | 0.80x | 200 ms | 251 ms |
| first-hit | accounts-usd-card-all-months | dclMs | 225 ms | 279 ms | +24.0% | 0.81x | 225 ms | 279 ms |
| first-hit | accounts-usd-card-all-months | loadMs | 257 ms | 313 ms | +21.8% | 0.82x | 257 ms | 313 ms |
| first-hit | accounts-usd-card-all-months | readyMs | 235 ms | 290 ms | +23.4% | 0.81x | 235 ms | 290 ms |
| first-hit | accounts-usd-card-all-months | transferBytes | 404.3 KB | 407.2 KB | +0.7% | 0.99x | 404.3 KB | 407.2 KB |
| first-hit | accounts-usd-card-all-months | jsBytes | 252.2 KB | 254.6 KB | +1.0% | 0.99x | 252.2 KB | 254.6 KB |
| first-hit | transactions | ttfbMs | 160 ms | 209 ms | +30.6% | 0.77x | 160 ms | 209 ms |
| first-hit | transactions | dclMs | 180 ms | 230 ms | +27.8% | 0.78x | 180 ms | 230 ms |
| first-hit | transactions | loadMs | 218 ms | 269 ms | +23.4% | 0.81x | 218 ms | 269 ms |
| first-hit | transactions | readyMs | 194 ms | 245 ms | +26.3% | 0.79x | 194 ms | 245 ms |
| first-hit | transactions | transferBytes | 404.5 KB | 404.7 KB | +0.0% | 1.00x | 404.5 KB | 404.7 KB |
| first-hit | transactions | jsBytes | 257.2 KB | 257.3 KB | +0.0% | 1.00x | 257.2 KB | 257.3 KB |
| first-hit | transactions-last-month | ttfbMs | 156 ms | 201 ms | +28.8% | 0.78x | 156 ms | 201 ms |
| first-hit | transactions-last-month | dclMs | 179 ms | 223 ms | +24.6% | 0.80x | 179 ms | 223 ms |
| first-hit | transactions-last-month | loadMs | 223 ms | 268 ms | +20.2% | 0.83x | 223 ms | 268 ms |
| first-hit | transactions-last-month | readyMs | 197 ms | 242 ms | +22.8% | 0.81x | 197 ms | 242 ms |
| first-hit | transactions-last-month | transferBytes | 410.4 KB | 410.5 KB | +0.0% | 1.00x | 410.4 KB | 410.5 KB |
| first-hit | transactions-last-month | jsBytes | 257.2 KB | 257.3 KB | +0.0% | 1.00x | 257.2 KB | 257.3 KB |
| first-hit | review | ttfbMs | 163 ms | 204 ms | +25.2% | 0.80x | 163 ms | 204 ms |
| first-hit | review | dclMs | 184 ms | 225 ms | +22.3% | 0.82x | 184 ms | 225 ms |
| first-hit | review | loadMs | 218 ms | 260 ms | +19.3% | 0.84x | 218 ms | 260 ms |
| first-hit | review | readyMs | 196 ms | 237 ms | +20.9% | 0.83x | 196 ms | 237 ms |
| first-hit | review | transferBytes | 422.0 KB | 422.2 KB | +0.0% | 1.00x | 422.0 KB | 422.2 KB |
| first-hit | review | jsBytes | 264.3 KB | 264.4 KB | +0.0% | 1.00x | 264.3 KB | 264.4 KB |
| first-hit | review-no-merchant | ttfbMs | 151 ms | 198 ms | +31.1% | 0.76x | 151 ms | 198 ms |
| first-hit | review-no-merchant | dclMs | 172 ms | 219 ms | +27.3% | 0.79x | 172 ms | 219 ms |
| first-hit | review-no-merchant | loadMs | 203 ms | 250 ms | +23.2% | 0.81x | 203 ms | 250 ms |
| first-hit | review-no-merchant | readyMs | 181 ms | 228 ms | +26.0% | 0.79x | 181 ms | 228 ms |
| first-hit | review-no-merchant | transferBytes | 403.5 KB | 403.7 KB | +0.0% | 1.00x | 403.5 KB | 403.7 KB |
| first-hit | review-no-merchant | jsBytes | 264.3 KB | 264.4 KB | +0.0% | 1.00x | 264.3 KB | 264.4 KB |
| first-hit | review-transfers | ttfbMs | 152 ms | 200 ms | +31.6% | 0.76x | 152 ms | 200 ms |
| first-hit | review-transfers | dclMs | 173 ms | 223 ms | +28.9% | 0.78x | 173 ms | 223 ms |
| first-hit | review-transfers | loadMs | 202 ms | 254 ms | +25.7% | 0.80x | 202 ms | 254 ms |
| first-hit | review-transfers | readyMs | 181 ms | 232 ms | +28.2% | 0.78x | 181 ms | 232 ms |
| first-hit | review-transfers | transferBytes | 403.7 KB | 403.9 KB | +0.0% | 1.00x | 403.7 KB | 403.9 KB |
| first-hit | review-transfers | jsBytes | 264.3 KB | 264.4 KB | +0.0% | 1.00x | 264.3 KB | 264.4 KB |
| first-hit | review-duplicates | ttfbMs | 151 ms | 201 ms | +33.1% | 0.75x | 151 ms | 201 ms |
| first-hit | review-duplicates | dclMs | 174 ms | 223 ms | +28.2% | 0.78x | 174 ms | 223 ms |
| first-hit | review-duplicates | loadMs | 201 ms | 250 ms | +24.4% | 0.80x | 201 ms | 250 ms |
| first-hit | review-duplicates | readyMs | 180 ms | 230 ms | +27.8% | 0.78x | 180 ms | 230 ms |
| first-hit | review-duplicates | transferBytes | 402.3 KB | 402.4 KB | +0.0% | 1.00x | 402.3 KB | 402.4 KB |
| first-hit | review-duplicates | jsBytes | 264.3 KB | 264.4 KB | +0.0% | 1.00x | 264.3 KB | 264.4 KB |
| first-hit | import | ttfbMs | 103 ms | 148 ms | +43.7% | 0.70x | 103 ms | 148 ms |
| first-hit | import | dclMs | 121 ms | 170 ms | +40.5% | 0.71x | 121 ms | 170 ms |
| first-hit | import | loadMs | 145 ms | 196 ms | +35.2% | 0.74x | 145 ms | 196 ms |
| first-hit | import | readyMs | 126 ms | 175 ms | +38.9% | 0.72x | 126 ms | 175 ms |
| first-hit | import | transferBytes | 387.6 KB | 387.9 KB | +0.1% | 1.00x | 387.6 KB | 387.9 KB |
| first-hit | import | jsBytes | 251.7 KB | 251.9 KB | +0.1% | 1.00x | 251.7 KB | 251.9 KB |
| first-hit | rules | ttfbMs | 150 ms | 149 ms | -0.7% | 1.01x | 150 ms | 149 ms |
| first-hit | rules | dclMs | 172 ms | 170 ms | -1.2% | 1.01x | 172 ms | 170 ms |
| first-hit | rules | loadMs | 200 ms | 199 ms | -0.5% | 1.01x | 200 ms | 199 ms |
| first-hit | rules | readyMs | 179 ms | 178 ms | -0.6% | 1.01x | 179 ms | 178 ms |
| first-hit | rules | transferBytes | 397.6 KB | 397.6 KB | +0.0% | 1.00x | 397.6 KB | 397.6 KB |
| first-hit | rules | jsBytes | 258.2 KB | 258.3 KB | +0.0% | 1.00x | 258.2 KB | 258.3 KB |
| first-hit | settings | ttfbMs | 148 ms | 150 ms | +1.4% | 0.99x | 148 ms | 150 ms |
| first-hit | settings | dclMs | 170 ms | 172 ms | +1.2% | 0.99x | 170 ms | 172 ms |
| first-hit | settings | loadMs | 197 ms | 200 ms | +1.5% | 0.98x | 197 ms | 200 ms |
| first-hit | settings | readyMs | 176 ms | 179 ms | +1.7% | 0.98x | 176 ms | 179 ms |
| first-hit | settings | transferBytes | 390.7 KB | 392.2 KB | +0.4% | 1.00x | 390.7 KB | 392.2 KB |
| first-hit | settings | jsBytes | 252.6 KB | 253.8 KB | +0.5% | 1.00x | 252.6 KB | 253.8 KB |
| nav | overview → budget | readyMs | 160 ms | 201 ms | +25.6% | 0.80x | 163 ms | 203 ms |
| nav | budget → overview | readyMs | 158 ms | 258 ms | +63.3% | 0.61x | 159 ms | 259 ms |
| nav | overview → accounts | readyMs | 215 ms | 275 ms | +27.9% | 0.78x | 215 ms | 275 ms |
| nav | accounts → overview | readyMs | 157 ms | 250 ms | +59.2% | 0.63x | 163 ms | 251 ms |
| nav | overview → transactions | readyMs | 177 ms | 238 ms | +34.5% | 0.74x | 179 ms | 238 ms |
| nav | transactions → overview | readyMs | 155 ms | 257 ms | +65.8% | 0.60x | 163 ms | 257 ms |
| nav | overview → review | readyMs | 182 ms | 246 ms | +35.2% | 0.74x | 182 ms | 250 ms |
| nav | review → overview | readyMs | 155 ms | 259 ms | +67.1% | 0.60x | 164 ms | 261 ms |
| nav | overview → import | readyMs | 108 ms | 158 ms | +46.3% | 0.68x | 109 ms | 168 ms |
| nav | import → overview | readyMs | 160 ms | 254 ms | +58.8% | 0.63x | 160 ms | 256 ms |
| nav | overview → rules | readyMs | 172 ms | 170 ms | -1.2% | 1.01x | 174 ms | 174 ms |
| nav | rules → overview | readyMs | 171 ms | 258 ms | +50.9% | 0.66x | 171 ms | 259 ms |
| nav | overview → settings | readyMs | 162 ms | 218 ms | +34.6% | 0.74x | 163 ms | 221 ms |
| nav | settings → budget | readyMs | 159 ms | 219 ms | +37.7% | 0.73x | 161 ms | 220 ms |
| nav | budget → accounts | readyMs | 221 ms | 274 ms | +24.0% | 0.81x | 232 ms | 276 ms |
| nav | accounts → budget | readyMs | 161 ms | 215 ms | +33.5% | 0.75x | 165 ms | 220 ms |
| nav | budget → transactions | readyMs | 173 ms | 232 ms | +34.1% | 0.75x | 177 ms | 238 ms |
| nav | transactions → budget | readyMs | 156 ms | 207 ms | +32.7% | 0.75x | 158 ms | 209 ms |
| nav | budget → review | readyMs | 176 ms | 227 ms | +29.0% | 0.78x | 177 ms | 235 ms |
| nav | review → budget | readyMs | 156 ms | 209 ms | +34.0% | 0.75x | 158 ms | 215 ms |
| nav | budget → import | readyMs | 105 ms | 156 ms | +48.6% | 0.67x | 109 ms | 160 ms |
| nav | import → budget | readyMs | 163 ms | 219 ms | +34.4% | 0.74x | 163 ms | 222 ms |
| nav | budget → rules | readyMs | 166 ms | 167 ms | +0.6% | 0.99x | 168 ms | 171 ms |
| nav | rules → budget | readyMs | 162 ms | 214 ms | +32.1% | 0.76x | 166 ms | 214 ms |
| nav | budget → settings | readyMs | 163 ms | 211 ms | +29.4% | 0.77x | 169 ms | 216 ms |
| nav | settings → accounts | readyMs | 219 ms | 277 ms | +26.5% | 0.79x | 223 ms | 286 ms |
| nav | accounts → transactions | readyMs | 172 ms | 224 ms | +30.2% | 0.77x | 176 ms | 234 ms |
| nav | transactions → accounts | readyMs | 214 ms | 262 ms | +22.4% | 0.82x | 219 ms | 270 ms |
| nav | accounts → review | readyMs | 179 ms | 227 ms | +26.8% | 0.79x | 184 ms | 233 ms |
| nav | review → accounts | readyMs | 214 ms | 264 ms | +23.4% | 0.81x | 214 ms | 266 ms |
| nav | accounts → import | readyMs | 104 ms | 156 ms | +50.0% | 0.67x | 109 ms | 168 ms |
| nav | import → accounts | readyMs | 223 ms | 275 ms | +23.3% | 0.81x | 225 ms | 276 ms |
| nav | accounts → rules | readyMs | 163 ms | 167 ms | +2.5% | 0.98x | 168 ms | 167 ms |
| nav | rules → accounts | readyMs | 221 ms | 272 ms | +23.1% | 0.81x | 228 ms | 274 ms |
| nav | accounts → settings | readyMs | 164 ms | 213 ms | +29.9% | 0.77x | 166 ms | 220 ms |
| nav | settings → transactions | readyMs | 176 ms | 233 ms | +32.4% | 0.76x | 180 ms | 235 ms |
| nav | transactions → review | readyMs | 169 ms | 227 ms | +34.3% | 0.74x | 171 ms | 227 ms |
| nav | review → transactions | readyMs | 167 ms | 226 ms | +35.3% | 0.74x | 171 ms | 226 ms |
| nav | transactions → import | readyMs | 103 ms | 152 ms | +47.6% | 0.68x | 110 ms | 161 ms |
| nav | import → transactions | readyMs | 173 ms | 230 ms | +32.9% | 0.75x | 175 ms | 235 ms |
| nav | transactions → rules | readyMs | 157 ms | 158 ms | +0.6% | 0.99x | 158 ms | 160 ms |
| nav | rules → transactions | readyMs | 175 ms | 228 ms | +30.3% | 0.77x | 178 ms | 230 ms |
| nav | transactions → settings | readyMs | 153 ms | 206 ms | +34.6% | 0.74x | 154 ms | 207 ms |
| nav | settings → review | readyMs | 176 ms | 226 ms | +28.4% | 0.78x | 179 ms | 228 ms |
| nav | review → import | readyMs | 106 ms | 161 ms | +51.9% | 0.66x | 111 ms | 162 ms |
| nav | import → review | readyMs | 174 ms | 232 ms | +33.3% | 0.75x | 176 ms | 238 ms |
| nav | review → rules | readyMs | 156 ms | 163 ms | +4.5% | 0.96x | 158 ms | 171 ms |
| nav | rules → review | readyMs | 175 ms | 233 ms | +33.1% | 0.75x | 183 ms | 233 ms |
| nav | review → settings | readyMs | 156 ms | 212 ms | +35.9% | 0.74x | 157 ms | 214 ms |
| nav | settings → import | readyMs | 108 ms | 168 ms | +55.6% | 0.64x | 109 ms | 170 ms |
| nav | import → rules | readyMs | 158 ms | 171 ms | +8.2% | 0.92x | 160 ms | 173 ms |
| nav | rules → import | readyMs | 106 ms | 156 ms | +47.2% | 0.68x | 109 ms | 167 ms |
| nav | import → settings | readyMs | 160 ms | 219 ms | +36.9% | 0.73x | 161 ms | 221 ms |
| nav | settings → rules | readyMs | 167 ms | 168 ms | +0.6% | 0.99x | 170 ms | 170 ms |
| nav | rules → settings | readyMs | 164 ms | 207 ms | +26.2% | 0.79x | 169 ms | 219 ms |
| nav | settings → overview | readyMs | 169 ms | 266 ms | +57.4% | 0.64x | 173 ms | 266 ms |
| interaction | budget-save-amount | shownMs | 295 ms | 344 ms | +16.6% | 0.86x | 303 ms | 349 ms |
| interaction | budget-save-amount | settledMs | 295 ms | 344 ms | +16.6% | 0.86x | 303 ms | 349 ms |
| interaction | transaction-recategorize | shownMs | 298 ms | 345 ms | +15.8% | 0.86x | 309 ms | 349 ms |
| interaction | transaction-recategorize | settledMs | 298 ms | 345 ms | +15.8% | 0.86x | 309 ms | 349 ms |
| interaction | rule-add | shownMs | 298 ms | 299 ms | +0.3% | 1.00x | 304 ms | 306 ms |
| interaction | rule-add | settledMs | 298 ms | 299 ms | +0.3% | 1.00x | 304 ms | 306 ms |
| interaction | review-accept-group | shownMs | 361 ms | 450 ms | +24.7% | 0.80x | 367 ms | 467 ms |
| interaction | review-accept-group | settledMs | 361 ms | 450 ms | +24.7% | 0.80x | 367 ms | 467 ms |
| interaction | review-mark-transfer | shownMs | 300 ms | 347 ms | +15.7% | 0.86x | 307 ms | 351 ms |
| interaction | review-mark-transfer | settledMs | 300 ms | 347 ms | +15.7% | 0.86x | 307 ms | 351 ms |
| interaction | settings-add-category | shownMs | 295 ms | 294 ms | -0.3% | 1.00x | 299 ms | 296 ms |
| interaction | settings-add-category | settledMs | 295 ms | 294 ms | -0.3% | 1.00x | 299 ms | 296 ms |
| interaction | budget-previous-month | settledMs | 158 ms | 205 ms | +29.7% | 0.77x | 161 ms | 217 ms |
| interaction | budget-view-combined | settledMs | 161 ms | 198 ms | +23.0% | 0.81x | 168 ms | 202 ms |
| interaction | transactions-previous-month | settledMs | 170 ms | 217 ms | +27.6% | 0.78x | 173 ms | 224 ms |
| interaction | accounts-period-all-months | settledMs | 207 ms | 248 ms | +19.8% | 0.83x | 210 ms | 259 ms |
| interaction | accounts-switch-to-eur | settledMs | 202 ms | 247 ms | +22.3% | 0.82x | 208 ms | 253 ms |
| import | 2,000 rows | doneMs | 345 ms | 397 ms | +15.1% | 0.87x | 349 ms | 403 ms |
| import | 2,000 rows | fileBytes | 124.9 KB | 124.9 KB | 0.0% | 1.00x | 124.9 KB | 124.9 KB |
| import | 10,000 rows | doneMs | 670 ms | 729 ms | +8.8% | 0.92x | 673 ms | 731 ms |
| import | 10,000 rows | fileBytes | 626.5 KB | 626.5 KB | 0.0% | 1.00x | 626.5 KB | 626.5 KB |
| auth | log in → Enter Code (/login/mfa) | readyMs | 359 ms | 358 ms | -0.3% | 1.00x | 366 ms | 372 ms |
| auth | verify code → Overview | readyMs | 527 ms | 627 ms | +19.0% | 0.84x | 551 ms | 632 ms |
| auth | log in → Set Up Authenticator (/login/mfa/setup) | readyMs | 359 ms | 358 ms | -0.3% | 1.00x | 360 ms | 362 ms |
| db | action: budget-save-amount | pgMs | 2.4 ms | 2.8 ms | +20.3% | 0.83x | 3.3 ms | 2.9 ms |
| db | action: transaction-recategorize | pgMs | 2.5 ms | 2.4 ms | -1.4% | 1.01x | 2.9 ms | 2.8 ms |
| db | action: rule-add | pgMs | 1.8 ms | 2.2 ms | +19.7% | 0.84x | 2.2 ms | 3.0 ms |
| db | action: review-accept-group | pgMs | 7.9 ms | 9.0 ms | +14.2% | 0.88x | 8.1 ms | 9.8 ms |
| db | action: review-mark-transfer | pgMs | 4.6 ms | 5.3 ms | +13.9% | 0.88x | 5.2 ms | 5.6 ms |
| db | action: settings-add-category | pgMs | 2.0 ms | 1.8 ms | -8.1% | 1.09x | 2.8 ms | 2.3 ms |
| db | action: budget-previous-month | pgMs | 1.1 ms | 1.2 ms | +17.1% | 0.85x | 1.4 ms | 2.0 ms |
| db | action: budget-view-combined | pgMs | 1.1 ms | 1.1 ms | -1.0% | 1.01x | 1.4 ms | 1.9 ms |
| db | action: transactions-previous-month | pgMs | 1.2 ms | 1.3 ms | +8.6% | 0.92x | 1.3 ms | 1.5 ms |
| db | action: accounts-period-all-months | pgMs | 1.6 ms | 1.9 ms | +18.1% | 0.85x | 2.0 ms | 2.1 ms |
| db | action: accounts-switch-to-eur | pgMs | 1.3 ms | 1.7 ms | +32.5% | 0.75x | 1.4 ms | 1.9 ms |
| db | import: 2,000 rows | pgMs | 37 ms | 38 ms | +4.6% | 0.96x | 37 ms | 39 ms |
| db | import: 10,000 rows | pgMs | 177 ms | 184 ms | +3.7% | 0.96x | 181 ms | 185 ms |
| db | page: login | pgMs | 0.0 ms | 0.0 ms | – | – | 0.0 ms | 0.0 ms |
| db | page: overview | pgMs | 2.5 ms | 3.0 ms | +22.3% | 0.82x | 4.8 ms | 3.2 ms |
| db | page: budget-us | pgMs | 1.5 ms | 1.9 ms | +33.6% | 0.75x | 1.6 ms | 1.9 ms |
| db | page: budget-germany | pgMs | 1.3 ms | 1.9 ms | +52.8% | 0.65x | 1.8 ms | 2.4 ms |
| db | page: budget-combined | pgMs | 1.2 ms | 1.7 ms | +37.0% | 0.73x | 1.6 ms | 2.0 ms |
| db | page: accounts-usd-card | pgMs | 2.0 ms | 2.3 ms | +14.4% | 0.87x | 2.0 ms | 2.4 ms |
| db | page: accounts-eur-girokonto | pgMs | 1.4 ms | 1.5 ms | +6.2% | 0.94x | 1.5 ms | 1.6 ms |
| db | page: accounts-usd-card-all-months | pgMs | 2.0 ms | 2.2 ms | +13.9% | 0.88x | 2.2 ms | 2.3 ms |
| db | page: transactions | pgMs | 1.2 ms | 1.4 ms | +21.9% | 0.82x | 1.3 ms | 1.5 ms |
| db | page: transactions-last-month | pgMs | 1.5 ms | 1.8 ms | +24.0% | 0.81x | 1.7 ms | 2.8 ms |
| db | page: review | pgMs | 3.5 ms | 3.8 ms | +9.2% | 0.92x | 3.6 ms | 3.9 ms |
| db | page: review-no-merchant | pgMs | 3.3 ms | 3.8 ms | +15.3% | 0.87x | 3.4 ms | 3.9 ms |
| db | page: review-transfers | pgMs | 3.1 ms | 3.9 ms | +25.7% | 0.80x | 3.6 ms | 4.1 ms |
| db | page: review-duplicates | pgMs | 3.5 ms | 4.0 ms | +15.2% | 0.87x | 3.6 ms | 4.1 ms |
| db | page: import | pgMs | 0.5 ms | 0.7 ms | +41.1% | 0.71x | 0.5 ms | 0.7 ms |
| db | page: rules | pgMs | 0.6 ms | 0.7 ms | +15.8% | 0.86x | 0.7 ms | 0.8 ms |
| db | page: settings | pgMs | 0.6 ms | 0.6 ms | +11.3% | 0.90x | 0.6 ms | 0.7 ms |
| build | next build | wallMs | 6,216 ms | 6,257 ms | +0.7% | 0.99x | 6,216 ms | 6,257 ms |
| build | client JS in .next/static | uncompressedBytes | 1,174.0 KB | 1,213.3 KB | +3.4% | 0.97x | 1,174.0 KB | 1,213.3 KB |
| build | npm run test | wallMs | 7,947 ms | 8,887 ms | +11.8% | 0.89x | 7,947 ms | 8,887 ms |
| build | npm run typecheck | wallMs | 2,245 ms | 2,317 ms | +3.2% | 0.97x | 2,245 ms | 2,317 ms |
| build | npm run lint | wallMs | 2,935 ms | 3,043 ms | +3.7% | 0.96x | 2,935 ms | 3,043 ms |
| seed | seed at scale 1 | wallMs | 13,889 ms | 14,356 ms | +3.4% | 0.97x | 13,889 ms | 14,356 ms |
