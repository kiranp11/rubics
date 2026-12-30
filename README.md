# Cube helper

A web page that helps a young child solve a 2x2 cube. She shows the cube to the
camera, then follows one spoken, animated turn at a time. The camera checks each
turn before moving on. Everything runs in the browser; no pictures leave the device.

## Run it

    npm start     # http://localhost:8000
    npm test

The local server also saves run logs (words and numbers, no pictures) in `logs/`,
which Git ignores. The published page keeps no logs.

To find out why a cube is missed, open http://localhost:8000/?pictures. That also
saves camera pictures in `logs/`. It only works on the local server.

To test on a phone with logs, run `python3 serve.py --phone` and open the link it
prints on a phone on the same Wi-Fi. The phone warns about the certificate once.

## How it fits together

| File | Job |
| --- | --- |
| `js/config.js` | The name shown and spoken |
| `js/stickers.js` | Finds a cube with dark lines between its squares |
| `js/detect.js` | Finds other cubes in the camera picture |
| `js/colours.js` | Reads the colours and works out the whole cube from four sides |
| `js/lesson.js` | Plans the turns as three small goals |
| `js/check.js` | Checks each turn from the back of the cube |
| `js/scan.js`, `js/cube3d.js`, `js/app.js` | Camera, 3D cube and screens |
| `js/words.js`, `voice/` | Everything it says, and the recordings |

After changing a sentence or the name, record again with `tools/record-voice.py`
(instructions inside). Until then the browser's own voice is used.

It expects standard colours: white opposite yellow, red opposite orange, blue
opposite green.

The voice is computer-made, designed and recorded with
[Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) (Apache 2.0). The font is [Baloo 2](https://github.com/EkType/Baloo2) (SIL Open Font License).
