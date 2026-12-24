# Suburb data

`suburbs.json` holds the 1,895 suburbs and localities of South Australia. Each row has the
official name, the postcode and the centre of the boundary. The centre is rounded to three
decimal places, which is about 100 metres. It describes the suburb and never a person's address.

| | |
|---|---|
| Source | "Suburbs", Department for Housing and Urban Development, Government of South Australia |
| Catalogue page | <https://data.sa.gov.au/data/dataset/suburb-boundaries> |
| Service | `LSADataStore/SuburbsAndLocalities` on `lsa3.geohub.sa.gov.au` |
| Edition | Downloaded on 23 December 2026; the service has no edition number |
| Licence | [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/), as the catalogue page states |
| Changes | Names are in title case, boundaries are reduced to centres, and centres are rounded |

**Attribution:** Contains data from the Government of South Australia, licensed under Creative
Commons Attribution 4.0, with changes.

## Postcodes

The postcode is a column in the government data, so nothing here is matched by location or
guessed. The source gives one postcode for each locality. Australia Post remains the authority on
postcodes, so a post box or a locality with two postcodes may differ.

## Update

The download is about 220 KB of names, postcodes and centres, without the boundaries.

```bash
curl --fail --output /tmp/sa-suburbs.json \
  "https://lsa3.geohub.sa.gov.au/server/rest/services/LSADataStore/SuburbsAndLocalities/FeatureServer/0/query?where=1%3D1&outFields=postcode,suburb&returnGeometry=false&returnCentroid=true&outSR=4326&orderByFields=objectid&f=json"
cd backend
python3 -I scripts/build_suburbs.py /tmp/sa-suburbs.json src/garderobe/data/suburbs.json
```

The script stops when the download is partial, repeats a name or falls outside the state. A name
that disappears needs a decision before release, because people may have saved it. New names that
title case gets wrong belong in `SPELLINGS` in the script.
