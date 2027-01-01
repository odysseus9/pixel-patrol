# Pixel Patrol

An 8-bit arcade game built with Claude, one request at a time.

Drive a lone cyberpunk scout vehicle through a burned-out city at sunset. Jump the trenches and wrecks, shoot the cyborg scorpions, and bring down the gunships before they bring you down.

**Play it:** https://odysseus9.github.io/pixel-patrol/

## Controls

| Action | Keyboard | Phone |
| --- | --- | --- |
| Jump | Space, W or Up | Tap the left half |
| Fire | X, F or Right (hold for rapid fire) | Tap the right half |
| Pause | P | |
| Mute | M | |

## How to survive

- The roof gun aims at gunships by itself. Hold fire whenever one is on screen.
- A red beam means the gunship is about to shoot. Jump as the burst arrives.
- Small scorpions can be jumped or shot. Giants can only be shot.

## Change it

- `game.js` holds the rules. The `SETTINGS` block at the top controls speed, jump power, health, points, and how often gunships attack.
- `art.js` draws all the pictures.
- `index.html` and `style.css` are the page around the game.
