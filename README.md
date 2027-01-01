# Pixel Patrol

An 8-bit arcade game built with Claude, one request at a time.

Drive a lone armored scout vehicle through a burned-out city at sunset. Jump the trenches and wrecks, shoot the cyborg scorpions, and bring down the gunships before they bring you down.

**Play it:** https://odysseus9.github.io/pixel-patrol/

## Controls

| Action | Keyboard | Phone |
| --- | --- | --- |
| Jump | Space, W or Up | Tap the left half |
| Machine gun: ground and air | X or Right (hold) | Hold the lower right |
| Missile: air only | Z | Tap the upper right |
| Pause | P | |
| Mute | M | |

## How to survive

- The machine gun aims itself: nearest scorpion first, gunship if the road is clear.
- Save missiles for gunships. They need a target to lock on to and take time to reload.
- A red beam means the gunship is about to shoot. Jump as the burst arrives.
- Small scorpions can be jumped or shot. Giants can only be shot.

## Change it

- `game.js` holds the rules. The `SETTINGS` block at the top controls speed, jump power, health, points, and how often gunships attack.
- `art.js` draws all the pictures.
- `index.html` and `style.css` are the page around the game.
