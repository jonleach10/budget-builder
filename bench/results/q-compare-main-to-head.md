# q-head-lat20 against q-main-lat20

- Before: q-main-lat20, scale 1, commit 2389ae639813f95d4e8feab3a7e1b4079d94c67b, 2026-12-15T19:15:08.085Z
- After: q-head-lat20, scale 1, commit 7edddbafc0e016f5cccdfecf0136be9e3d525490, 2026-12-15T19:31:52.975Z
- Delta is the change in the median; speed-up is the before median over the after median, so above 1x is better.

| Section | Name | Metric | Before median | After median | Delta | Speed-up | Before p95 | After p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| page | login (cold) | ttfbMs | 2.0 ms | 2.0 ms | 0.0% | 1.00x | 2.0 ms | 2.0 ms |
| page | login (cold) | dclMs | 17 ms | 16 ms | -5.9% | 1.06x | 17 ms | 17 ms |
| page | login (cold) | loadMs | 33 ms | 32 ms | -3.0% | 1.03x | 34 ms | 33 ms |
| page | login (cold) | readyMs | 39 ms | 39 ms | 0.0% | 1.00x | 41 ms | 39 ms |
| page | login (cold) | transferBytes | 345.7 KB | 305.3 KB | -11.7% | 1.13x | 345.7 KB | 305.3 KB |
| page | login (cold) | jsBytes | 215.2 KB | 214.7 KB | -0.2% | 1.00x | 215.2 KB | 214.7 KB |
| page | overview (cold) | ttfbMs | 148 ms | 153 ms | +3.4% | 0.97x | 149 ms | 156 ms |
| page | overview (cold) | dclMs | 169 ms | 172 ms | +1.8% | 0.98x | 170 ms | 174 ms |
| page | overview (cold) | loadMs | 197 ms | 196 ms | -0.5% | 1.01x | 198 ms | 199 ms |
| page | overview (cold) | readyMs | 176 ms | 178 ms | +1.1% | 0.99x | 177 ms | 181 ms |
| page | overview (cold) | transferBytes | 391.3 KB | 294.7 KB | -24.7% | 1.33x | 391.3 KB | 294.7 KB |
| page | overview (cold) | jsBytes | 251.2 KB | 191.3 KB | -23.8% | 1.31x | 251.2 KB | 191.3 KB |
| page | budget-us (cold) | ttfbMs | 147 ms | 149 ms | +1.4% | 0.99x | 148 ms | 151 ms |
| page | budget-us (cold) | dclMs | 168 ms | 169 ms | +0.6% | 0.99x | 169 ms | 171 ms |
| page | budget-us (cold) | loadMs | 196 ms | 195 ms | -0.5% | 1.01x | 197 ms | 196 ms |
| page | budget-us (cold) | readyMs | 175 ms | 175 ms | 0.0% | 1.00x | 176 ms | 177 ms |
| page | budget-us (cold) | transferBytes | 394.1 KB | 292.8 KB | -25.7% | 1.35x | 394.1 KB | 292.8 KB |
| page | budget-us (cold) | jsBytes | 254.7 KB | 191.3 KB | -24.9% | 1.33x | 254.7 KB | 191.3 KB |
| page | budget-germany (cold) | ttfbMs | 146 ms | 149 ms | +2.1% | 0.98x | 147 ms | 151 ms |
| page | budget-germany (cold) | dclMs | 168 ms | 169 ms | +0.6% | 0.99x | 169 ms | 171 ms |
| page | budget-germany (cold) | loadMs | 196 ms | 194 ms | -1.0% | 1.01x | 197 ms | 196 ms |
| page | budget-germany (cold) | readyMs | 175 ms | 175 ms | 0.0% | 1.00x | 176 ms | 178 ms |
| page | budget-germany (cold) | transferBytes | 393.1 KB | 292.5 KB | -25.6% | 1.34x | 393.1 KB | 292.5 KB |
| page | budget-germany (cold) | jsBytes | 254.7 KB | 191.3 KB | -24.9% | 1.33x | 254.7 KB | 191.3 KB |
| page | budget-combined (cold) | ttfbMs | 146 ms | 149 ms | +2.1% | 0.98x | 147 ms | 151 ms |
| page | budget-combined (cold) | dclMs | 167 ms | 168 ms | +0.6% | 0.99x | 170 ms | 170 ms |
| page | budget-combined (cold) | loadMs | 195 ms | 193 ms | -1.0% | 1.01x | 198 ms | 195 ms |
| page | budget-combined (cold) | readyMs | 174 ms | 174 ms | 0.0% | 1.00x | 176 ms | 176 ms |
| page | budget-combined (cold) | transferBytes | 393.6 KB | 292.3 KB | -25.8% | 1.35x | 393.6 KB | 292.3 KB |
| page | budget-combined (cold) | jsBytes | 254.7 KB | 191.3 KB | -24.9% | 1.33x | 254.7 KB | 191.3 KB |
| page | accounts-usd-card (cold) | ttfbMs | 197 ms | 149 ms | -24.4% | 1.32x | 199 ms | 151 ms |
| page | accounts-usd-card (cold) | dclMs | 221 ms | 169 ms | -23.5% | 1.31x | 226 ms | 171 ms |
| page | accounts-usd-card (cold) | loadMs | 254 ms | 198 ms | -22.0% | 1.28x | 259 ms | 201 ms |
| page | accounts-usd-card (cold) | readyMs | 231 ms | 178 ms | -22.9% | 1.30x | 236 ms | 181 ms |
| page | accounts-usd-card (cold) | transferBytes | 404.3 KB | 300.2 KB | -25.8% | 1.35x | 404.3 KB | 300.2 KB |
| page | accounts-usd-card (cold) | jsBytes | 252.2 KB | 188.1 KB | -25.4% | 1.34x | 252.2 KB | 188.1 KB |
| page | accounts-eur-girokonto (cold) | ttfbMs | 193 ms | 148 ms | -23.3% | 1.30x | 195 ms | 150 ms |
| page | accounts-eur-girokonto (cold) | dclMs | 219 ms | 169 ms | -22.8% | 1.30x | 222 ms | 171 ms |
| page | accounts-eur-girokonto (cold) | loadMs | 248 ms | 195 ms | -21.4% | 1.27x | 251 ms | 196 ms |
| page | accounts-eur-girokonto (cold) | readyMs | 227 ms | 176 ms | -22.5% | 1.29x | 229 ms | 177 ms |
| page | accounts-eur-girokonto (cold) | transferBytes | 393.6 KB | 289.0 KB | -26.6% | 1.36x | 393.6 KB | 289.1 KB |
| page | accounts-eur-girokonto (cold) | jsBytes | 252.2 KB | 188.1 KB | -25.4% | 1.34x | 252.2 KB | 188.1 KB |
| page | accounts-usd-card-all-months (cold) | ttfbMs | 196 ms | 149 ms | -24.0% | 1.32x | 198 ms | 152 ms |
| page | accounts-usd-card-all-months (cold) | dclMs | 221 ms | 169 ms | -23.5% | 1.31x | 224 ms | 172 ms |
| page | accounts-usd-card-all-months (cold) | loadMs | 254 ms | 198 ms | -22.0% | 1.28x | 256 ms | 201 ms |
| page | accounts-usd-card-all-months (cold) | readyMs | 231 ms | 179 ms | -22.5% | 1.29x | 233 ms | 181 ms |
| page | accounts-usd-card-all-months (cold) | transferBytes | 404.3 KB | 300.2 KB | -25.8% | 1.35x | 404.3 KB | 300.2 KB |
| page | accounts-usd-card-all-months (cold) | jsBytes | 252.2 KB | 188.1 KB | -25.4% | 1.34x | 252.2 KB | 188.1 KB |
| page | transactions (cold) | ttfbMs | 149 ms | 152 ms | +2.0% | 0.98x | 152 ms | 153 ms |
| page | transactions (cold) | dclMs | 170 ms | 172 ms | +1.2% | 0.99x | 173 ms | 173 ms |
| page | transactions (cold) | loadMs | 209 ms | 206 ms | -1.4% | 1.01x | 211 ms | 208 ms |
| page | transactions (cold) | readyMs | 185 ms | 185 ms | 0.0% | 1.00x | 188 ms | 186 ms |
| page | transactions (cold) | transferBytes | 404.5 KB | 298.2 KB | -26.3% | 1.36x | 404.5 KB | 298.3 KB |
| page | transactions (cold) | jsBytes | 257.2 KB | 191.5 KB | -25.6% | 1.34x | 257.2 KB | 191.5 KB |
| page | transactions-last-month (cold) | ttfbMs | 152 ms | 153 ms | +0.7% | 0.99x | 153 ms | 155 ms |
| page | transactions-last-month (cold) | dclMs | 173 ms | 173 ms | 0.0% | 1.00x | 174 ms | 175 ms |
| page | transactions-last-month (cold) | loadMs | 216 ms | 213 ms | -1.4% | 1.01x | 218 ms | 216 ms |
| page | transactions-last-month (cold) | readyMs | 191 ms | 191 ms | 0.0% | 1.00x | 193 ms | 193 ms |
| page | transactions-last-month (cold) | transferBytes | 410.4 KB | 304.1 KB | -25.9% | 1.35x | 410.4 KB | 304.1 KB |
| page | transactions-last-month (cold) | jsBytes | 257.2 KB | 191.5 KB | -25.6% | 1.34x | 257.2 KB | 191.5 KB |
| page | review (cold) | ttfbMs | 153 ms | 158 ms | +3.3% | 0.97x | 154 ms | 160 ms |
| page | review (cold) | dclMs | 173 ms | 177 ms | +2.3% | 0.98x | 176 ms | 179 ms |
| page | review (cold) | loadMs | 209 ms | 215 ms | +2.9% | 0.97x | 212 ms | 216 ms |
| page | review (cold) | readyMs | 186 ms | 195 ms | +4.8% | 0.95x | 189 ms | 197 ms |
| page | review (cold) | transferBytes | 422.0 KB | 358.2 KB | -15.1% | 1.18x | 422.0 KB | 358.2 KB |
| page | review (cold) | jsBytes | 264.3 KB | 199.4 KB | -24.6% | 1.33x | 264.3 KB | 199.4 KB |
| page | review-no-merchant (cold) | ttfbMs | 150 ms | 154 ms | +2.7% | 0.97x | 152 ms | 157 ms |
| page | review-no-merchant (cold) | dclMs | 171 ms | 174 ms | +1.8% | 0.98x | 173 ms | 178 ms |
| page | review-no-merchant (cold) | loadMs | 202 ms | 201 ms | -0.5% | 1.00x | 204 ms | 205 ms |
| page | review-no-merchant (cold) | readyMs | 180 ms | 183 ms | +1.7% | 0.98x | 182 ms | 187 ms |
| page | review-no-merchant (cold) | transferBytes | 403.5 KB | 354.9 KB | -12.0% | 1.14x | 403.5 KB | 354.9 KB |
| page | review-no-merchant (cold) | jsBytes | 264.3 KB | 199.4 KB | -24.6% | 1.33x | 264.3 KB | 199.4 KB |
| page | review-transfers (cold) | ttfbMs | 150 ms | 158 ms | +5.3% | 0.95x | 151 ms | 160 ms |
| page | review-transfers (cold) | dclMs | 172 ms | 177 ms | +2.9% | 0.97x | 173 ms | 180 ms |
| page | review-transfers (cold) | loadMs | 202 ms | 204 ms | +1.0% | 0.99x | 202 ms | 206 ms |
| page | review-transfers (cold) | readyMs | 180 ms | 186 ms | +3.3% | 0.97x | 181 ms | 188 ms |
| page | review-transfers (cold) | transferBytes | 403.7 KB | 354.8 KB | -12.1% | 1.14x | 403.7 KB | 354.8 KB |
| page | review-transfers (cold) | jsBytes | 264.3 KB | 199.4 KB | -24.6% | 1.33x | 264.3 KB | 199.4 KB |
| page | review-duplicates (cold) | ttfbMs | 150 ms | 154 ms | +2.7% | 0.97x | 151 ms | 157 ms |
| page | review-duplicates (cold) | dclMs | 171 ms | 174 ms | +1.8% | 0.98x | 172 ms | 176 ms |
| page | review-duplicates (cold) | loadMs | 197 ms | 198 ms | +0.5% | 0.99x | 199 ms | 201 ms |
| page | review-duplicates (cold) | readyMs | 177 ms | 180 ms | +1.7% | 0.98x | 178 ms | 183 ms |
| page | review-duplicates (cold) | transferBytes | 402.3 KB | 354.1 KB | -12.0% | 1.14x | 402.3 KB | 354.1 KB |
| page | review-duplicates (cold) | jsBytes | 264.3 KB | 199.4 KB | -24.6% | 1.33x | 264.3 KB | 199.4 KB |
| page | import (cold) | ttfbMs | 97 ms | 145 ms | +49.5% | 0.67x | 100 ms | 146 ms |
| page | import (cold) | dclMs | 117 ms | 166 ms | +41.9% | 0.70x | 119 ms | 168 ms |
| page | import (cold) | loadMs | 142 ms | 189 ms | +33.1% | 0.75x | 143 ms | 191 ms |
| page | import (cold) | readyMs | 122 ms | 171 ms | +40.2% | 0.71x | 124 ms | 172 ms |
| page | import (cold) | transferBytes | 387.6 KB | 280.1 KB | -27.7% | 1.38x | 387.6 KB | 280.1 KB |
| page | import (cold) | jsBytes | 251.7 KB | 184.6 KB | -26.7% | 1.36x | 251.7 KB | 184.6 KB |
| page | rules (cold) | ttfbMs | 146 ms | 148 ms | +1.4% | 0.99x | 146 ms | 149 ms |
| page | rules (cold) | dclMs | 168 ms | 168 ms | 0.0% | 1.00x | 170 ms | 171 ms |
| page | rules (cold) | loadMs | 197 ms | 198 ms | +0.5% | 0.99x | 200 ms | 200 ms |
| page | rules (cold) | readyMs | 175 ms | 179 ms | +2.3% | 0.98x | 178 ms | 182 ms |
| page | rules (cold) | transferBytes | 397.6 KB | 328.9 KB | -17.3% | 1.21x | 397.6 KB | 329.0 KB |
| page | rules (cold) | jsBytes | 258.2 KB | 190.7 KB | -26.1% | 1.35x | 258.2 KB | 190.7 KB |
| page | settings (cold) | ttfbMs | 145 ms | 146 ms | +0.7% | 0.99x | 147 ms | 148 ms |
| page | settings (cold) | dclMs | 167 ms | 166 ms | -0.6% | 1.01x | 170 ms | 170 ms |
| page | settings (cold) | loadMs | 195 ms | 192 ms | -1.5% | 1.02x | 198 ms | 195 ms |
| page | settings (cold) | readyMs | 174 ms | 172 ms | -1.1% | 1.01x | 177 ms | 176 ms |
| page | settings (cold) | transferBytes | 390.7 KB | 285.1 KB | -27.0% | 1.37x | 390.7 KB | 285.1 KB |
| page | settings (cold) | jsBytes | 252.6 KB | 187.2 KB | -25.9% | 1.35x | 252.6 KB | 187.2 KB |
| page | login (warm) | ttfbMs | 1.0 ms | 1.0 ms | 0.0% | 1.00x | 1.0 ms | 1.0 ms |
| page | login (warm) | dclMs | 5.0 ms | 4.0 ms | -20.0% | 1.25x | 5.0 ms | 5.0 ms |
| page | login (warm) | loadMs | 8.0 ms | 8.0 ms | 0.0% | 1.00x | 9.0 ms | 8.0 ms |
| page | login (warm) | readyMs | 9.0 ms | 14 ms | +55.6% | 0.64x | 15 ms | 15 ms |
| page | login (warm) | transferBytes | 117.4 KB | 77.1 KB | -34.4% | 1.52x | 117.4 KB | 77.1 KB |
| page | login (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | overview (warm) | ttfbMs | 146 ms | 153 ms | +4.8% | 0.95x | 149 ms | 154 ms |
| page | overview (warm) | dclMs | 157 ms | 159 ms | +1.3% | 0.99x | 163 ms | 164 ms |
| page | overview (warm) | loadMs | 166 ms | 169 ms | +1.8% | 0.98x | 168 ms | 173 ms |
| page | overview (warm) | readyMs | 162 ms | 168 ms | +3.7% | 0.96x | 165 ms | 172 ms |
| page | overview (warm) | transferBytes | 127.2 KB | 90.0 KB | -29.2% | 1.41x | 136.8 KB | 104.0 KB |
| page | overview (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-us (warm) | ttfbMs | 144 ms | 149 ms | +3.5% | 0.97x | 149 ms | 152 ms |
| page | budget-us (warm) | dclMs | 153 ms | 158 ms | +3.3% | 0.97x | 161 ms | 162 ms |
| page | budget-us (warm) | loadMs | 164 ms | 169 ms | +3.0% | 0.97x | 171 ms | 173 ms |
| page | budget-us (warm) | readyMs | 163 ms | 167 ms | +2.5% | 0.98x | 166 ms | 172 ms |
| page | budget-us (warm) | transferBytes | 126.5 KB | 88.1 KB | -30.3% | 1.44x | 140.2 KB | 97.9 KB |
| page | budget-us (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-germany (warm) | ttfbMs | 144 ms | 150 ms | +4.2% | 0.96x | 147 ms | 153 ms |
| page | budget-germany (warm) | dclMs | 153 ms | 160 ms | +4.6% | 0.96x | 157 ms | 163 ms |
| page | budget-germany (warm) | loadMs | 165 ms | 170 ms | +3.0% | 0.97x | 169 ms | 174 ms |
| page | budget-germany (warm) | readyMs | 163 ms | 168 ms | +3.1% | 0.97x | 167 ms | 173 ms |
| page | budget-germany (warm) | transferBytes | 125.5 KB | 87.9 KB | -30.0% | 1.43x | 135.1 KB | 97.6 KB |
| page | budget-germany (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | budget-combined (warm) | ttfbMs | 144 ms | 150 ms | +4.2% | 0.96x | 148 ms | 152 ms |
| page | budget-combined (warm) | dclMs | 155 ms | 160 ms | +3.2% | 0.97x | 161 ms | 162 ms |
| page | budget-combined (warm) | loadMs | 165 ms | 171 ms | +3.6% | 0.96x | 168 ms | 172 ms |
| page | budget-combined (warm) | readyMs | 162 ms | 169 ms | +4.3% | 0.96x | 165 ms | 171 ms |
| page | budget-combined (warm) | transferBytes | 126.0 KB | 87.6 KB | -30.5% | 1.44x | 135.6 KB | 101.6 KB |
| page | budget-combined (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-usd-card (warm) | ttfbMs | 197 ms | 150 ms | -23.9% | 1.31x | 199 ms | 153 ms |
| page | accounts-usd-card (warm) | dclMs | 207 ms | 159 ms | -23.2% | 1.30x | 214 ms | 164 ms |
| page | accounts-usd-card (warm) | loadMs | 222 ms | 174 ms | -21.6% | 1.28x | 230 ms | 179 ms |
| page | accounts-usd-card (warm) | readyMs | 220 ms | 172 ms | -21.8% | 1.28x | 228 ms | 177 ms |
| page | accounts-usd-card (warm) | transferBytes | 139.2 KB | 98.7 KB | -29.1% | 1.41x | 152.9 KB | 108.4 KB |
| page | accounts-usd-card (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-eur-girokonto (warm) | ttfbMs | 195 ms | 149 ms | -23.6% | 1.31x | 195 ms | 151 ms |
| page | accounts-eur-girokonto (warm) | dclMs | 206 ms | 157 ms | -23.8% | 1.31x | 213 ms | 165 ms |
| page | accounts-eur-girokonto (warm) | loadMs | 218 ms | 168 ms | -22.9% | 1.30x | 227 ms | 172 ms |
| page | accounts-eur-girokonto (warm) | readyMs | 216 ms | 166 ms | -23.1% | 1.30x | 224 ms | 170 ms |
| page | accounts-eur-girokonto (warm) | transferBytes | 128.5 KB | 87.5 KB | -31.9% | 1.47x | 142.2 KB | 87.6 KB |
| page | accounts-eur-girokonto (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | accounts-usd-card-all-months (warm) | ttfbMs | 196 ms | 148 ms | -24.5% | 1.32x | 198 ms | 152 ms |
| page | accounts-usd-card-all-months (warm) | dclMs | 208 ms | 158 ms | -24.0% | 1.32x | 213 ms | 162 ms |
| page | accounts-usd-card-all-months (warm) | loadMs | 225 ms | 173 ms | -23.1% | 1.30x | 230 ms | 176 ms |
| page | accounts-usd-card-all-months (warm) | readyMs | 223 ms | 171 ms | -23.3% | 1.30x | 228 ms | 175 ms |
| page | accounts-usd-card-all-months (warm) | transferBytes | 139.3 KB | 98.7 KB | -29.1% | 1.41x | 148.8 KB | 112.7 KB |
| page | accounts-usd-card-all-months (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | transactions (warm) | ttfbMs | 147 ms | 150 ms | +2.0% | 0.98x | 149 ms | 152 ms |
| page | transactions (warm) | dclMs | 157 ms | 161 ms | +2.5% | 0.98x | 175 ms | 178 ms |
| page | transactions (warm) | loadMs | 179 ms | 184 ms | +2.8% | 0.97x | 185 ms | 187 ms |
| page | transactions (warm) | readyMs | 175 ms | 178 ms | +1.7% | 0.98x | 179 ms | 182 ms |
| page | transactions (warm) | transferBytes | 134.4 KB | 93.4 KB | -30.5% | 1.44x | 148.1 KB | 107.4 KB |
| page | transactions (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | transactions-last-month (warm) | ttfbMs | 151 ms | 152 ms | +0.7% | 0.99x | 153 ms | 155 ms |
| page | transactions-last-month (warm) | dclMs | 164 ms | 164 ms | 0.0% | 1.00x | 175 ms | 180 ms |
| page | transactions-last-month (warm) | loadMs | 191 ms | 191 ms | 0.0% | 1.00x | 193 ms | 197 ms |
| page | transactions-last-month (warm) | readyMs | 188 ms | 188 ms | 0.0% | 1.00x | 190 ms | 192 ms |
| page | transactions-last-month (warm) | transferBytes | 140.2 KB | 99.2 KB | -29.3% | 1.41x | 149.8 KB | 108.9 KB |
| page | transactions-last-month (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review (warm) | ttfbMs | 151 ms | 159 ms | +5.3% | 0.95x | 153 ms | 161 ms |
| page | review (warm) | dclMs | 163 ms | 167 ms | +2.5% | 0.98x | 174 ms | 170 ms |
| page | review (warm) | loadMs | 179 ms | 186 ms | +3.9% | 0.96x | 183 ms | 189 ms |
| page | review (warm) | readyMs | 176 ms | 184 ms | +4.5% | 0.96x | 180 ms | 187 ms |
| page | review (warm) | transferBytes | 144.8 KB | 105.6 KB | -27.1% | 1.37x | 158.5 KB | 105.6 KB |
| page | review (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-no-merchant (warm) | ttfbMs | 148 ms | 156 ms | +5.4% | 0.95x | 151 ms | 161 ms |
| page | review-no-merchant (warm) | dclMs | 157 ms | 168 ms | +7.0% | 0.93x | 163 ms | 171 ms |
| page | review-no-merchant (warm) | loadMs | 170 ms | 178 ms | +4.7% | 0.96x | 176 ms | 184 ms |
| page | review-no-merchant (warm) | readyMs | 169 ms | 177 ms | +4.7% | 0.95x | 174 ms | 182 ms |
| page | review-no-merchant (warm) | transferBytes | 126.3 KB | 102.4 KB | -19.0% | 1.23x | 140.0 KB | 140.1 KB |
| page | review-no-merchant (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-transfers (warm) | ttfbMs | 149 ms | 158 ms | +6.0% | 0.94x | 152 ms | 159 ms |
| page | review-transfers (warm) | dclMs | 159 ms | 167 ms | +5.0% | 0.95x | 164 ms | 170 ms |
| page | review-transfers (warm) | loadMs | 171 ms | 179 ms | +4.7% | 0.96x | 172 ms | 181 ms |
| page | review-transfers (warm) | readyMs | 169 ms | 177 ms | +4.7% | 0.95x | 171 ms | 179 ms |
| page | review-transfers (warm) | transferBytes | 126.5 KB | 102.2 KB | -19.2% | 1.24x | 136.1 KB | 156.1 KB |
| page | review-transfers (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | review-duplicates (warm) | ttfbMs | 148 ms | 156 ms | +5.4% | 0.95x | 150 ms | 159 ms |
| page | review-duplicates (warm) | dclMs | 157 ms | 167 ms | +6.4% | 0.94x | 159 ms | 171 ms |
| page | review-duplicates (warm) | loadMs | 165 ms | 172 ms | +4.2% | 0.96x | 168 ms | 177 ms |
| page | review-duplicates (warm) | readyMs | 164 ms | 171 ms | +4.3% | 0.96x | 167 ms | 175 ms |
| page | review-duplicates (warm) | transferBytes | 125.1 KB | 101.6 KB | -18.8% | 1.23x | 134.7 KB | 155.5 KB |
| page | review-duplicates (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | import (warm) | ttfbMs | 96 ms | 145 ms | +51.0% | 0.66x | 99 ms | 146 ms |
| page | import (warm) | dclMs | 103 ms | 156 ms | +51.5% | 0.66x | 106 ms | 157 ms |
| page | import (warm) | loadMs | 111 ms | 164 ms | +47.7% | 0.68x | 114 ms | 167 ms |
| page | import (warm) | readyMs | 110 ms | 158 ms | +43.6% | 0.70x | 113 ms | 165 ms |
| page | import (warm) | transferBytes | 123.0 KB | 82.2 KB | -33.2% | 1.50x | 132.6 KB | 92.0 KB |
| page | import (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | rules (warm) | ttfbMs | 145 ms | 148 ms | +2.1% | 0.98x | 147 ms | 150 ms |
| page | rules (warm) | dclMs | 154 ms | 157 ms | +1.9% | 0.98x | 156 ms | 159 ms |
| page | rules (warm) | loadMs | 167 ms | 169 ms | +1.2% | 0.99x | 168 ms | 171 ms |
| page | rules (warm) | readyMs | 165 ms | 167 ms | +1.2% | 0.99x | 166 ms | 169 ms |
| page | rules (warm) | transferBytes | 126.5 KB | 85.0 KB | -32.8% | 1.49x | 140.2 KB | 139.0 KB |
| page | rules (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| page | settings (warm) | ttfbMs | 144 ms | 146 ms | +1.4% | 0.99x | 147 ms | 150 ms |
| page | settings (warm) | dclMs | 153 ms | 156 ms | +2.0% | 0.98x | 157 ms | 159 ms |
| page | settings (warm) | loadMs | 164 ms | 167 ms | +1.8% | 0.98x | 167 ms | 172 ms |
| page | settings (warm) | readyMs | 163 ms | 166 ms | +1.8% | 0.98x | 164 ms | 170 ms |
| page | settings (warm) | transferBytes | 125.2 KB | 84.5 KB | -32.6% | 1.48x | 134.8 KB | 94.3 KB |
| page | settings (warm) | jsBytes | 0.0 KB | 0.0 KB | – | – | 0.0 KB | 0.0 KB |
| first-hit | login | ttfbMs | 6.0 ms | 6.0 ms | 0.0% | 1.00x | 6.0 ms | 6.0 ms |
| first-hit | login | dclMs | 27 ms | 26 ms | -3.7% | 1.04x | 27 ms | 26 ms |
| first-hit | login | loadMs | 46 ms | 45 ms | -2.2% | 1.02x | 46 ms | 45 ms |
| first-hit | login | readyMs | 110 ms | 95 ms | -13.6% | 1.16x | 110 ms | 95 ms |
| first-hit | login | transferBytes | 345.7 KB | 305.3 KB | -11.7% | 1.13x | 345.7 KB | 305.3 KB |
| first-hit | login | jsBytes | 215.2 KB | 214.7 KB | -0.2% | 1.00x | 215.2 KB | 214.7 KB |
| first-hit | overview | ttfbMs | 157 ms | 166 ms | +5.7% | 0.95x | 157 ms | 166 ms |
| first-hit | overview | dclMs | 183 ms | 191 ms | +4.4% | 0.96x | 183 ms | 191 ms |
| first-hit | overview | loadMs | 209 ms | 215 ms | +2.9% | 0.97x | 209 ms | 215 ms |
| first-hit | overview | readyMs | 189 ms | 197 ms | +4.2% | 0.96x | 189 ms | 197 ms |
| first-hit | overview | transferBytes | 391.3 KB | 294.7 KB | -24.7% | 1.33x | 391.3 KB | 294.7 KB |
| first-hit | overview | jsBytes | 251.2 KB | 191.3 KB | -23.8% | 1.31x | 251.2 KB | 191.3 KB |
| first-hit | budget-us | ttfbMs | 154 ms | 157 ms | +1.9% | 0.98x | 154 ms | 157 ms |
| first-hit | budget-us | dclMs | 172 ms | 174 ms | +1.2% | 0.99x | 172 ms | 174 ms |
| first-hit | budget-us | loadMs | 201 ms | 199 ms | -1.0% | 1.01x | 201 ms | 199 ms |
| first-hit | budget-us | readyMs | 181 ms | 182 ms | +0.6% | 0.99x | 181 ms | 182 ms |
| first-hit | budget-us | transferBytes | 394.1 KB | 292.8 KB | -25.7% | 1.35x | 394.1 KB | 292.8 KB |
| first-hit | budget-us | jsBytes | 254.7 KB | 191.3 KB | -24.9% | 1.33x | 254.7 KB | 191.3 KB |
| first-hit | budget-germany | ttfbMs | 154 ms | 153 ms | -0.6% | 1.01x | 154 ms | 153 ms |
| first-hit | budget-germany | dclMs | 176 ms | 172 ms | -2.3% | 1.02x | 176 ms | 172 ms |
| first-hit | budget-germany | loadMs | 204 ms | 197 ms | -3.4% | 1.04x | 204 ms | 197 ms |
| first-hit | budget-germany | readyMs | 183 ms | 178 ms | -2.7% | 1.03x | 183 ms | 178 ms |
| first-hit | budget-germany | transferBytes | 393.1 KB | 292.5 KB | -25.6% | 1.34x | 393.1 KB | 292.5 KB |
| first-hit | budget-germany | jsBytes | 254.7 KB | 191.3 KB | -24.9% | 1.33x | 254.7 KB | 191.3 KB |
| first-hit | budget-combined | ttfbMs | 148 ms | 151 ms | +2.0% | 0.98x | 148 ms | 151 ms |
| first-hit | budget-combined | dclMs | 170 ms | 171 ms | +0.6% | 0.99x | 170 ms | 171 ms |
| first-hit | budget-combined | loadMs | 197 ms | 195 ms | -1.0% | 1.01x | 197 ms | 195 ms |
| first-hit | budget-combined | readyMs | 176 ms | 177 ms | +0.6% | 0.99x | 176 ms | 177 ms |
| first-hit | budget-combined | transferBytes | 393.6 KB | 292.3 KB | -25.8% | 1.35x | 393.6 KB | 292.3 KB |
| first-hit | budget-combined | jsBytes | 254.7 KB | 191.3 KB | -24.9% | 1.33x | 254.7 KB | 191.3 KB |
| first-hit | accounts-usd-card | ttfbMs | 208 ms | 163 ms | -21.6% | 1.28x | 208 ms | 163 ms |
| first-hit | accounts-usd-card | dclMs | 231 ms | 184 ms | -20.3% | 1.26x | 231 ms | 184 ms |
| first-hit | accounts-usd-card | loadMs | 263 ms | 212 ms | -19.4% | 1.24x | 263 ms | 212 ms |
| first-hit | accounts-usd-card | readyMs | 241 ms | 192 ms | -20.3% | 1.26x | 241 ms | 192 ms |
| first-hit | accounts-usd-card | transferBytes | 404.3 KB | 300.2 KB | -25.8% | 1.35x | 404.3 KB | 300.2 KB |
| first-hit | accounts-usd-card | jsBytes | 252.2 KB | 188.1 KB | -25.4% | 1.34x | 252.2 KB | 188.1 KB |
| first-hit | accounts-eur-girokonto | ttfbMs | 198 ms | 154 ms | -22.2% | 1.29x | 198 ms | 154 ms |
| first-hit | accounts-eur-girokonto | dclMs | 222 ms | 173 ms | -22.1% | 1.28x | 222 ms | 173 ms |
| first-hit | accounts-eur-girokonto | loadMs | 250 ms | 198 ms | -20.8% | 1.26x | 250 ms | 198 ms |
| first-hit | accounts-eur-girokonto | readyMs | 229 ms | 180 ms | -21.4% | 1.27x | 229 ms | 180 ms |
| first-hit | accounts-eur-girokonto | transferBytes | 393.6 KB | 289.1 KB | -26.5% | 1.36x | 393.6 KB | 289.1 KB |
| first-hit | accounts-eur-girokonto | jsBytes | 252.2 KB | 188.1 KB | -25.4% | 1.34x | 252.2 KB | 188.1 KB |
| first-hit | accounts-usd-card-all-months | ttfbMs | 200 ms | 154 ms | -23.0% | 1.30x | 200 ms | 154 ms |
| first-hit | accounts-usd-card-all-months | dclMs | 225 ms | 175 ms | -22.2% | 1.29x | 225 ms | 175 ms |
| first-hit | accounts-usd-card-all-months | loadMs | 257 ms | 204 ms | -20.6% | 1.26x | 257 ms | 204 ms |
| first-hit | accounts-usd-card-all-months | readyMs | 235 ms | 184 ms | -21.7% | 1.28x | 235 ms | 184 ms |
| first-hit | accounts-usd-card-all-months | transferBytes | 404.3 KB | 300.1 KB | -25.8% | 1.35x | 404.3 KB | 300.1 KB |
| first-hit | accounts-usd-card-all-months | jsBytes | 252.2 KB | 188.1 KB | -25.4% | 1.34x | 252.2 KB | 188.1 KB |
| first-hit | transactions | ttfbMs | 160 ms | 164 ms | +2.5% | 0.98x | 160 ms | 164 ms |
| first-hit | transactions | dclMs | 180 ms | 182 ms | +1.1% | 0.99x | 180 ms | 182 ms |
| first-hit | transactions | loadMs | 218 ms | 216 ms | -0.9% | 1.01x | 218 ms | 216 ms |
| first-hit | transactions | readyMs | 194 ms | 196 ms | +1.0% | 0.99x | 194 ms | 196 ms |
| first-hit | transactions | transferBytes | 404.5 KB | 298.2 KB | -26.3% | 1.36x | 404.5 KB | 298.2 KB |
| first-hit | transactions | jsBytes | 257.2 KB | 191.5 KB | -25.6% | 1.34x | 257.2 KB | 191.5 KB |
| first-hit | transactions-last-month | ttfbMs | 156 ms | 155 ms | -0.6% | 1.01x | 156 ms | 155 ms |
| first-hit | transactions-last-month | dclMs | 179 ms | 176 ms | -1.7% | 1.02x | 179 ms | 176 ms |
| first-hit | transactions-last-month | loadMs | 223 ms | 216 ms | -3.1% | 1.03x | 223 ms | 216 ms |
| first-hit | transactions-last-month | readyMs | 197 ms | 195 ms | -1.0% | 1.01x | 197 ms | 195 ms |
| first-hit | transactions-last-month | transferBytes | 410.4 KB | 304.1 KB | -25.9% | 1.35x | 410.4 KB | 304.1 KB |
| first-hit | transactions-last-month | jsBytes | 257.2 KB | 191.5 KB | -25.6% | 1.34x | 257.2 KB | 191.5 KB |
| first-hit | review | ttfbMs | 163 ms | 171 ms | +4.9% | 0.95x | 163 ms | 171 ms |
| first-hit | review | dclMs | 184 ms | 189 ms | +2.7% | 0.97x | 184 ms | 189 ms |
| first-hit | review | loadMs | 218 ms | 230 ms | +5.5% | 0.95x | 218 ms | 230 ms |
| first-hit | review | readyMs | 196 ms | 211 ms | +7.7% | 0.93x | 196 ms | 211 ms |
| first-hit | review | transferBytes | 422.0 KB | 358.2 KB | -15.1% | 1.18x | 422.0 KB | 358.2 KB |
| first-hit | review | jsBytes | 264.3 KB | 199.4 KB | -24.6% | 1.33x | 264.3 KB | 199.4 KB |
| first-hit | review-no-merchant | ttfbMs | 151 ms | 157 ms | +4.0% | 0.96x | 151 ms | 157 ms |
| first-hit | review-no-merchant | dclMs | 172 ms | 177 ms | +2.9% | 0.97x | 172 ms | 177 ms |
| first-hit | review-no-merchant | loadMs | 203 ms | 208 ms | +2.5% | 0.98x | 203 ms | 208 ms |
| first-hit | review-no-merchant | readyMs | 181 ms | 190 ms | +5.0% | 0.95x | 181 ms | 190 ms |
| first-hit | review-no-merchant | transferBytes | 403.5 KB | 354.9 KB | -12.0% | 1.14x | 403.5 KB | 354.9 KB |
| first-hit | review-no-merchant | jsBytes | 264.3 KB | 199.4 KB | -24.6% | 1.33x | 264.3 KB | 199.4 KB |
| first-hit | review-transfers | ttfbMs | 152 ms | 158 ms | +3.9% | 0.96x | 152 ms | 158 ms |
| first-hit | review-transfers | dclMs | 173 ms | 177 ms | +2.3% | 0.98x | 173 ms | 177 ms |
| first-hit | review-transfers | loadMs | 202 ms | 204 ms | +1.0% | 0.99x | 202 ms | 204 ms |
| first-hit | review-transfers | readyMs | 181 ms | 186 ms | +2.8% | 0.97x | 181 ms | 186 ms |
| first-hit | review-transfers | transferBytes | 403.7 KB | 354.8 KB | -12.1% | 1.14x | 403.7 KB | 354.8 KB |
| first-hit | review-transfers | jsBytes | 264.3 KB | 199.4 KB | -24.6% | 1.33x | 264.3 KB | 199.4 KB |
| first-hit | review-duplicates | ttfbMs | 151 ms | 154 ms | +2.0% | 0.98x | 151 ms | 154 ms |
| first-hit | review-duplicates | dclMs | 174 ms | 174 ms | 0.0% | 1.00x | 174 ms | 174 ms |
| first-hit | review-duplicates | loadMs | 201 ms | 198 ms | -1.5% | 1.02x | 201 ms | 198 ms |
| first-hit | review-duplicates | readyMs | 180 ms | 180 ms | 0.0% | 1.00x | 180 ms | 180 ms |
| first-hit | review-duplicates | transferBytes | 402.3 KB | 354.1 KB | -12.0% | 1.14x | 402.3 KB | 354.1 KB |
| first-hit | review-duplicates | jsBytes | 264.3 KB | 199.4 KB | -24.6% | 1.33x | 264.3 KB | 199.4 KB |
| first-hit | import | ttfbMs | 103 ms | 150 ms | +45.6% | 0.69x | 103 ms | 150 ms |
| first-hit | import | dclMs | 121 ms | 171 ms | +41.3% | 0.71x | 121 ms | 171 ms |
| first-hit | import | loadMs | 145 ms | 194 ms | +33.8% | 0.75x | 145 ms | 194 ms |
| first-hit | import | readyMs | 126 ms | 176 ms | +39.7% | 0.72x | 126 ms | 176 ms |
| first-hit | import | transferBytes | 387.6 KB | 280.1 KB | -27.7% | 1.38x | 387.6 KB | 280.1 KB |
| first-hit | import | jsBytes | 251.7 KB | 184.6 KB | -26.7% | 1.36x | 251.7 KB | 184.6 KB |
| first-hit | rules | ttfbMs | 150 ms | 154 ms | +2.7% | 0.97x | 150 ms | 154 ms |
| first-hit | rules | dclMs | 172 ms | 173 ms | +0.6% | 0.99x | 172 ms | 173 ms |
| first-hit | rules | loadMs | 200 ms | 202 ms | +1.0% | 0.99x | 200 ms | 202 ms |
| first-hit | rules | readyMs | 179 ms | 183 ms | +2.2% | 0.98x | 179 ms | 183 ms |
| first-hit | rules | transferBytes | 397.6 KB | 328.9 KB | -17.3% | 1.21x | 397.6 KB | 328.9 KB |
| first-hit | rules | jsBytes | 258.2 KB | 190.7 KB | -26.1% | 1.35x | 258.2 KB | 190.7 KB |
| first-hit | settings | ttfbMs | 148 ms | 152 ms | +2.7% | 0.97x | 148 ms | 152 ms |
| first-hit | settings | dclMs | 170 ms | 172 ms | +1.2% | 0.99x | 170 ms | 172 ms |
| first-hit | settings | loadMs | 197 ms | 197 ms | 0.0% | 1.00x | 197 ms | 197 ms |
| first-hit | settings | readyMs | 176 ms | 178 ms | +1.1% | 0.99x | 176 ms | 178 ms |
| first-hit | settings | transferBytes | 390.7 KB | 285.1 KB | -27.0% | 1.37x | 390.7 KB | 285.1 KB |
| first-hit | settings | jsBytes | 252.6 KB | 187.2 KB | -25.9% | 1.35x | 252.6 KB | 187.2 KB |
| nav | overview → budget | readyMs | 160 ms | 167 ms | +4.4% | 0.96x | 163 ms | 171 ms |
| nav | budget → overview | readyMs | 158 ms | 7.0 ms | -95.6% | 22.57x | 159 ms | 7.0 ms |
| nav | overview → accounts | readyMs | 215 ms | 164 ms | -23.7% | 1.31x | 215 ms | 164 ms |
| nav | accounts → overview | readyMs | 157 ms | 5.0 ms | -96.8% | 31.40x | 163 ms | 5.9 ms |
| nav | overview → transactions | readyMs | 177 ms | 174 ms | -1.7% | 1.02x | 179 ms | 176 ms |
| nav | transactions → overview | readyMs | 155 ms | 5.0 ms | -96.8% | 31.00x | 163 ms | 5.0 ms |
| nav | overview → review | readyMs | 182 ms | 188 ms | +3.3% | 0.97x | 182 ms | 190 ms |
| nav | review → overview | readyMs | 155 ms | 7.0 ms | -95.5% | 22.14x | 164 ms | 7.9 ms |
| nav | overview → import | readyMs | 108 ms | 151 ms | +39.8% | 0.72x | 109 ms | 155 ms |
| nav | import → overview | readyMs | 160 ms | 7.0 ms | -95.6% | 22.86x | 160 ms | 7.0 ms |
| nav | overview → rules | readyMs | 172 ms | 160 ms | -7.0% | 1.07x | 174 ms | 163 ms |
| nav | rules → overview | readyMs | 171 ms | 7.0 ms | -95.9% | 24.43x | 171 ms | 8.8 ms |
| nav | overview → settings | readyMs | 162 ms | 161 ms | -0.6% | 1.01x | 163 ms | 163 ms |
| nav | settings → budget | readyMs | 159 ms | 8.0 ms | -95.0% | 19.88x | 161 ms | 8.0 ms |
| nav | budget → accounts | readyMs | 221 ms | 161 ms | -27.1% | 1.37x | 232 ms | 162 ms |
| nav | accounts → budget | readyMs | 161 ms | 8.0 ms | -95.0% | 20.13x | 165 ms | 8.9 ms |
| nav | budget → transactions | readyMs | 173 ms | 13 ms | -92.5% | 13.31x | 177 ms | 13 ms |
| nav | transactions → budget | readyMs | 156 ms | 5.0 ms | -96.8% | 31.20x | 158 ms | 5.9 ms |
| nav | budget → review | readyMs | 176 ms | 12 ms | -93.2% | 14.67x | 177 ms | 12 ms |
| nav | review → budget | readyMs | 156 ms | 9.0 ms | -94.2% | 17.33x | 158 ms | 9.0 ms |
| nav | budget → import | readyMs | 105 ms | 11 ms | -89.5% | 9.55x | 109 ms | 12 ms |
| nav | import → budget | readyMs | 163 ms | 13 ms | -92.0% | 12.54x | 163 ms | 14 ms |
| nav | budget → rules | readyMs | 166 ms | 12 ms | -92.8% | 13.83x | 168 ms | 12 ms |
| nav | rules → budget | readyMs | 162 ms | 12 ms | -92.6% | 13.50x | 166 ms | 12 ms |
| nav | budget → settings | readyMs | 163 ms | 12 ms | -92.6% | 13.58x | 169 ms | 12 ms |
| nav | settings → accounts | readyMs | 219 ms | 11 ms | -95.0% | 19.91x | 223 ms | 12 ms |
| nav | accounts → transactions | readyMs | 172 ms | 11 ms | -93.6% | 15.64x | 176 ms | 11 ms |
| nav | transactions → accounts | readyMs | 214 ms | 8.0 ms | -96.3% | 26.75x | 219 ms | 8.0 ms |
| nav | accounts → review | readyMs | 179 ms | 10 ms | -94.4% | 17.90x | 184 ms | 11 ms |
| nav | review → accounts | readyMs | 214 ms | 9.0 ms | -95.8% | 23.78x | 214 ms | 9.9 ms |
| nav | accounts → import | readyMs | 104 ms | 10 ms | -90.4% | 10.40x | 109 ms | 12 ms |
| nav | import → accounts | readyMs | 223 ms | 12 ms | -94.6% | 18.58x | 225 ms | 13 ms |
| nav | accounts → rules | readyMs | 163 ms | 11 ms | -93.3% | 14.82x | 168 ms | 11 ms |
| nav | rules → accounts | readyMs | 221 ms | 10 ms | -95.5% | 22.10x | 228 ms | 11 ms |
| nav | accounts → settings | readyMs | 164 ms | 10 ms | -93.9% | 16.40x | 166 ms | 11 ms |
| nav | settings → transactions | readyMs | 176 ms | 11 ms | -93.8% | 16.00x | 180 ms | 11 ms |
| nav | transactions → review | readyMs | 169 ms | 10 ms | -94.1% | 16.90x | 171 ms | 10 ms |
| nav | review → transactions | readyMs | 167 ms | 12 ms | -92.8% | 13.92x | 171 ms | 12 ms |
| nav | transactions → import | readyMs | 103 ms | 4.0 ms | -96.1% | 25.75x | 110 ms | 4.9 ms |
| nav | import → transactions | readyMs | 173 ms | 12 ms | -93.1% | 14.42x | 175 ms | 14 ms |
| nav | transactions → rules | readyMs | 157 ms | 9.0 ms | -94.3% | 17.44x | 158 ms | 11 ms |
| nav | rules → transactions | readyMs | 175 ms | 11 ms | -93.7% | 15.91x | 178 ms | 12 ms |
| nav | transactions → settings | readyMs | 153 ms | 9.0 ms | -94.1% | 17.00x | 154 ms | 9.0 ms |
| nav | settings → review | readyMs | 176 ms | 11 ms | -93.8% | 16.00x | 179 ms | 11 ms |
| nav | review → import | readyMs | 106 ms | 9.0 ms | -91.5% | 11.78x | 111 ms | 9.0 ms |
| nav | import → review | readyMs | 174 ms | 12 ms | -93.1% | 14.50x | 176 ms | 14 ms |
| nav | review → rules | readyMs | 156 ms | 9.0 ms | -94.2% | 17.33x | 158 ms | 9.0 ms |
| nav | rules → review | readyMs | 175 ms | 9.0 ms | -94.9% | 19.44x | 183 ms | 11 ms |
| nav | review → settings | readyMs | 156 ms | 9.0 ms | -94.2% | 17.33x | 157 ms | 9.9 ms |
| nav | settings → import | readyMs | 108 ms | 11 ms | -89.8% | 9.82x | 109 ms | 12 ms |
| nav | import → rules | readyMs | 158 ms | 12 ms | -92.4% | 13.17x | 160 ms | 12 ms |
| nav | rules → import | readyMs | 106 ms | 11 ms | -89.6% | 9.64x | 109 ms | 12 ms |
| nav | import → settings | readyMs | 160 ms | 13 ms | -91.9% | 12.31x | 161 ms | 13 ms |
| nav | settings → rules | readyMs | 167 ms | 11 ms | -93.4% | 15.18x | 170 ms | 12 ms |
| nav | rules → settings | readyMs | 164 ms | 11 ms | -93.3% | 14.91x | 169 ms | 11 ms |
| nav | settings → overview | readyMs | 169 ms | 12 ms | -92.9% | 14.08x | 173 ms | 12 ms |
| interaction | budget-save-amount | shownMs | 295 ms | 4.0 ms | -98.6% | 73.75x | 303 ms | 4.0 ms |
| interaction | budget-save-amount | settledMs | 295 ms | 209 ms | -29.2% | 1.41x | 303 ms | 216 ms |
| interaction | transaction-recategorize | shownMs | 298 ms | 5.0 ms | -98.3% | 59.60x | 309 ms | 5.7 ms |
| interaction | transaction-recategorize | settledMs | 298 ms | 179 ms | -39.9% | 1.66x | 309 ms | 180 ms |
| interaction | rule-add | shownMs | 298 ms | 5.0 ms | -98.3% | 59.60x | 304 ms | 6.0 ms |
| interaction | rule-add | settledMs | 298 ms | 215 ms | -27.9% | 1.39x | 304 ms | 218 ms |
| interaction | review-accept-group | shownMs | 361 ms | 8.0 ms | -97.8% | 45.13x | 367 ms | 9.0 ms |
| interaction | review-accept-group | settledMs | 361 ms | 272 ms | -24.7% | 1.33x | 367 ms | 288 ms |
| interaction | review-mark-transfer | shownMs | 300 ms | 4.0 ms | -98.7% | 75.00x | 307 ms | 4.0 ms |
| interaction | review-mark-transfer | settledMs | 300 ms | 204 ms | -32.0% | 1.47x | 307 ms | 213 ms |
| interaction | settings-add-category | shownMs | 295 ms | 4.0 ms | -98.6% | 73.75x | 299 ms | 5.0 ms |
| interaction | settings-add-category | settledMs | 295 ms | 303 ms | +2.7% | 0.97x | 299 ms | 307 ms |
| interaction | budget-previous-month | settledMs | 158 ms | 160 ms | +1.3% | 0.99x | 161 ms | 164 ms |
| interaction | budget-view-combined | settledMs | 161 ms | 6.0 ms | -96.3% | 26.83x | 168 ms | 6.0 ms |
| interaction | transactions-previous-month | settledMs | 170 ms | 174 ms | +2.4% | 0.98x | 173 ms | 176 ms |
| interaction | accounts-period-all-months | settledMs | 207 ms | 162 ms | -21.7% | 1.28x | 210 ms | 168 ms |
| interaction | accounts-switch-to-eur | settledMs | 202 ms | 157 ms | -22.3% | 1.29x | 208 ms | 164 ms |
| import | 2,000 rows | doneMs | 345 ms | 401 ms | +16.2% | 0.86x | 349 ms | 415 ms |
| import | 2,000 rows | fileBytes | 124.9 KB | 124.9 KB | 0.0% | 1.00x | 124.9 KB | 124.9 KB |
| import | 10,000 rows | doneMs | 670 ms | 726 ms | +8.4% | 0.92x | 673 ms | 738 ms |
| import | 10,000 rows | fileBytes | 626.5 KB | 626.5 KB | 0.0% | 1.00x | 626.5 KB | 626.5 KB |
| auth | log in → Enter Code (/login/mfa) | readyMs | 359 ms | 361 ms | +0.6% | 0.99x | 366 ms | 371 ms |
| auth | verify code → Overview | readyMs | 527 ms | 545 ms | +3.4% | 0.97x | 551 ms | 586 ms |
| auth | log in → Set Up Authenticator (/login/mfa/setup) | readyMs | 359 ms | 362 ms | +0.8% | 0.99x | 360 ms | 366 ms |
| db | action: budget-save-amount | pgMs | 2.4 ms | 2.1 ms | -12.5% | 1.14x | 3.3 ms | 3.2 ms |
| db | action: transaction-recategorize | pgMs | 2.5 ms | 0.9 ms | -62.8% | 2.69x | 2.9 ms | 1.1 ms |
| db | action: rule-add | pgMs | 1.8 ms | 1.2 ms | -37.3% | 1.59x | 2.2 ms | 1.2 ms |
| db | action: review-accept-group | pgMs | 7.9 ms | 17 ms | +119.5% | 0.46x | 8.1 ms | 24 ms |
| db | action: review-mark-transfer | pgMs | 4.6 ms | 9.7 ms | +109.8% | 0.48x | 5.2 ms | 12 ms |
| db | action: settings-add-category | pgMs | 2.0 ms | 1.0 ms | -50.2% | 2.01x | 2.8 ms | 1.0 ms |
| db | action: budget-previous-month | pgMs | 1.1 ms | 1.2 ms | +12.4% | 0.89x | 1.4 ms | 1.4 ms |
| db | action: budget-view-combined | pgMs | 1.1 ms | 0.0 ms | -100.0% | – | 1.4 ms | 0.0 ms |
| db | action: transactions-previous-month | pgMs | 1.2 ms | 0.7 ms | -37.9% | 1.61x | 1.3 ms | 1.4 ms |
| db | action: accounts-period-all-months | pgMs | 1.6 ms | 1.2 ms | -24.3% | 1.32x | 2.0 ms | 2.5 ms |
| db | action: accounts-switch-to-eur | pgMs | 1.3 ms | 1.0 ms | -22.7% | 1.29x | 1.4 ms | 2.0 ms |
| db | import: 2,000 rows | pgMs | 37 ms | 38 ms | +2.6% | 0.97x | 37 ms | 38 ms |
| db | import: 10,000 rows | pgMs | 177 ms | 176 ms | -0.9% | 1.01x | 181 ms | 178 ms |
| db | page: login | pgMs | 0.0 ms | 0.0 ms | – | – | 0.0 ms | 0.0 ms |
| db | page: overview | pgMs | 2.5 ms | 4.0 ms | +59.9% | 0.63x | 4.8 ms | 5.0 ms |
| db | page: budget-us | pgMs | 1.5 ms | 1.0 ms | -32.9% | 1.49x | 1.6 ms | 1.4 ms |
| db | page: budget-germany | pgMs | 1.3 ms | 1.7 ms | +34.1% | 0.75x | 1.8 ms | 2.4 ms |
| db | page: budget-combined | pgMs | 1.2 ms | 1.9 ms | +61.0% | 0.62x | 1.6 ms | 2.4 ms |
| db | page: accounts-usd-card | pgMs | 2.0 ms | 1.1 ms | -44.5% | 1.80x | 2.0 ms | 1.5 ms |
| db | page: accounts-eur-girokonto | pgMs | 1.4 ms | 0.7 ms | -51.6% | 2.07x | 1.5 ms | 0.8 ms |
| db | page: accounts-usd-card-all-months | pgMs | 2.0 ms | 1.2 ms | -39.5% | 1.65x | 2.2 ms | 1.5 ms |
| db | page: transactions | pgMs | 1.2 ms | 0.6 ms | -48.2% | 1.93x | 1.3 ms | 0.6 ms |
| db | page: transactions-last-month | pgMs | 1.5 ms | 0.8 ms | -48.3% | 1.93x | 1.7 ms | 0.8 ms |
| db | page: review | pgMs | 3.5 ms | 8.1 ms | +134.7% | 0.43x | 3.6 ms | 9.3 ms |
| db | page: review-no-merchant | pgMs | 3.3 ms | 7.0 ms | +112.6% | 0.47x | 3.4 ms | 8.2 ms |
| db | page: review-transfers | pgMs | 3.1 ms | 6.8 ms | +121.5% | 0.45x | 3.6 ms | 7.2 ms |
| db | page: review-duplicates | pgMs | 3.5 ms | 7.8 ms | +123.4% | 0.45x | 3.6 ms | 8.9 ms |
| db | page: import | pgMs | 0.5 ms | 0.1 ms | -74.3% | 3.88x | 0.5 ms | 0.1 ms |
| db | page: rules | pgMs | 0.6 ms | 0.2 ms | -62.7% | 2.68x | 0.7 ms | 0.3 ms |
| db | page: settings | pgMs | 0.6 ms | 0.2 ms | -71.4% | 3.49x | 0.6 ms | 0.2 ms |
| build | next build | wallMs | 6,216 ms | 5,854 ms | -5.8% | 1.06x | 6,216 ms | 5,854 ms |
| build | client JS in .next/static | uncompressedBytes | 1,174.0 KB | 1,240.3 KB | +5.7% | 0.95x | 1,174.0 KB | 1,240.3 KB |
| build | npm run test | wallMs | 7,947 ms | 10,186 ms | +28.2% | 0.78x | 7,947 ms | 10,186 ms |
| build | npm run typecheck | wallMs | 2,245 ms | 2,656 ms | +18.3% | 0.85x | 2,245 ms | 2,656 ms |
| build | npm run lint | wallMs | 2,935 ms | 915 ms | -68.8% | 3.21x | 2,935 ms | 915 ms |
| seed | seed at scale 1 | wallMs | 13,889 ms | 14,139 ms | +1.8% | 0.98x | 13,889 ms | 14,139 ms |
