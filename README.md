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
| End a radio call | C | |
| Pause | P | |
| Music on or off | N | |
| Mute everything | M | |

## How to survive

- The machine gun aims itself: nearest scorpion first, gunship if the road is clear.
- Save missiles for gunships. They need a target to lock on to and take time to reload.
- A red beam means the gunship is about to shoot. Jump as the burst arrives.
- Small scorpions can be jumped or shot. Giants can only be shot.

## Supply drops

| Drop | What it does |
| --- | --- |
| Multiplier | Adds one to your score multiplier, up to X5, for 14 seconds |
| Data cache | 250 points, times your multiplier |
| Force field | Absorbs one hit |
| Active camo | 9 seconds: gunships can't aim at you and scorpions ignore you. Holes and wrecks still hurt |
| Invincible | 7 seconds: nothing hurts you, and you ram through anything on the road |
| Attack drone | 20 seconds: a drone follows overhead and shoots the nearest enemy |

## Change it

- `game.js` holds the rules. The `SETTINGS` block at the top controls speed, jump power, health, points, and how often gunships attack.
- `sound.js` makes the music and effects. The `MIX` block at the top sets how loud each one is.
- `radio.js` holds the radio calls and portraits. The voice recordings are in `audio`.
- `art.js` draws all the pictures.
- `index.html` and `style.css` are the page around the game.

## Credits

Radio voices were generated with [Kokoro](https://github.com/thewh1teagle/kokoro-onnx), an open-source voice model, then processed to sound like a radio.
