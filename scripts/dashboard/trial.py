"""The 3D house as the page, five places round it (ADR-023), and the house's dashboard with it first."""

import copy

from . import entities as E
from .energia import parts
from .kodu import FAULTS, LATE, system
from .media import tv_card
from .overview import overview
from .primitives import DHW_START_TEXT, DHW_STOP_TEXT, dhw_action, roof_action, vent_modes
from .security import (
    ALARM_LINE,
    NOTICE,
    cam_detect,
    cam_path,
    cam_sub,
    camera_stills,
    camera_views,
    motion_groups,
    motion_names,
    plan_slice,
    system_cells,
)

# the Overview's pages the house page replaced, gone from the house since 2026-12-29 with the 3D view, whose
# switches are in Õu; the settings, the cameras' pages and Süsteem stay, linked from it
OLD_PAGES = (
    "kodu",
    "energia",
    "soojuspump",
    "ventilatsioon",
    "pergola",
    "valve",
    "kaamerad",
    "teler",
)

SETTINGS = [
    ("Soojuspump", "režiim, boileri siht, teavitused", "soojuspump-seaded"),
    ("Ventilatsioon", "ajakava, ECO, kamin, eemal", "komfovent-seaded"),
    ("Pergola", "vihmareegel, õhtune valgus", "pergola-seaded"),
    ("Teleri valgus", "heledus, ajad ja reeglid", E.TV_SETTINGS_PATH),
    ("Kaamerad", "liikumistuvastus, põhivood", "kaamerad-seaded"),
    ("Süsteem", "uuendused, võrk, telefon, börsi toorandmed", "susteem"),
    ("Vanad lehed", "Kodu, Energia, Soojuspump ja teised", "kodu"),
]


def path(name):
    return f"/lovelace/{name}"


def front(h):
    """Maja: what is said without asking, and what shows only while it is so."""
    return {
        "outdoor": {"entity": E.OUTDOOR, "name": "Õues"},
        "weather": E.WEATHER,
        "rain": E.RAIN_NOW,
        "people": [{"entity": e, "name": n.removesuffix(" on")} for e, n in h.people],
        "price": {
            "level": E.PRICE_LEVEL,
            "forecast": E.FORECAST,
            "bands": list(E.PRICE_BANDS),
            "window": {"entity": E.WASH, "hours": 4},
            "spent": [
                {"entity": E.YESTERDAY, "name": "Eile"},
                {"entity": E.MONTH, "name": "Sel kuul"},
            ],
        },
        "values": [
            {"entity": E.BOILER_TEMP, "name": "Soe vesi"},
            {"entity": E.PANEL_TEMP, "name": "Toas", "decimals": 1},
            {"entity": E.HUMIDITY, "name": "Niiskus"},
        ],
        "doors": [{"entity": e, "name": n} for e, n in E.DOORS],
        # the evening before the bin is taken, and the morning it is; days count from Sunday
        "bin": {"entity": E.BIN_OUT, "day": 4, "from": 19, "until": 8},
        "alarms": [{"entity": e, "name": n} for e, n in E.ALARMS],
        "faults": FAULTS,
        "late": LATE,
        "system": system(h)["items"],
    }


def toad(h, model):
    """Toad: the doors, the TV-wall light, the TV, the motion and the alarm."""
    alarms = [{"entity": e, "name": n} for e, n in E.ALARMS]
    plan = plan_slice(model, E.SHARED + E.PRIVATE)
    tv = tv_card(h)
    return {
        "doors": [{"entity": e, "name": n} for e, n in E.DOORS],
        "light": {
            "entity": E.TV_LIGHT,
            "name": "Teleri valgus",
            "tone": E.TV_TONE,
            "tones": list(E.TV_TONES),
        },
        "tv": {
            "name": "Teler",
            "entity": E.TV,
            "app": E.TV_APP,
            "sessions": E.TV_SESSIONS,
            "yesterday": E.TV_YESTERDAY,
            "apps": [
                {"name": n, "entity": e, "statistic": w["entity"]}
                for (n, e, _, _), w in zip(E.TV_APPS, E.tv_week["entities"], strict=True)
            ],
            "buttons": tv["buttons"],
            "profiles": tv["profiles"],
        },
        "motion": {
            "groups": motion_groups(motion_names(plan)),
            **({"plan": plan} if plan else {}),
        },
        "title": "Valve",
        "alarms": alarms,
        "states": [
            *[{"state": s, "text": t.lower()} for s, t in ALARM_LINE],
            {"state": "armed_*", "text": "valves"},
        ],
        "guard": system_cells(),
        "notice": NOTICE,
    }


def trend(key, name, *series, unit, start="readings", decimals=1):
    """One reading of Kliima's past: its (name, statistic, colour) lines over the page's period."""
    return {
        "key": key,
        "name": name,
        "since": E.SINCE[start],
        "unit": unit,
        "decimals": decimals,
        "series": [{"name": n, "statistic": s, "color": c} for n, s, c in series],
    }


def kliima():
    """Kliima: the room and the heating, the hot water, the ventilation, and their past."""
    return {
        "heating": {
            "entity": E.HEATING,
            "fault": E.HEATING_FAULT,
            "room": {"entity": E.PANEL_TEMP, "name": "Toas", "decimals": 1, "color": "orange"},
            "cells": [
                {"entity": E.HEATING_WATER, "name": "Küttevesi", "decimals": 0, "color": "heat"},
                {"entity": E.HUMIDITY, "name": "Niiskus", "decimals": 0, "color": "teal"},
            ],
            "shift": E.SHIFT_BASE,
            "shiftName": "Küttevee nihe",
            "auto": {
                "entity": E.HEAT_AUTO,
                "name": "Küte hinna järgi",
                "advice": E.SHADOW_OFFSET,
                "title": "Kütte soovitatav nihe",
            },
        },
        "water": {
            "title": "Soe vesi",
            "entity": E.DHW,
            "floor": E.DHW_FLOOR,
            "temp": {
                "entity": E.BOILER_TEMP,
                "name": "Boileri vesi",
                "decimals": 0,
                "color": "blue",
            },
            "boost": {
                "name": "Kiirsoojendus",
                "state": "performance",
                "start": dhw_action("performance", DHW_START_TEXT),
                "stop": dhw_action("on", DHW_STOP_TEXT),
                "running": "Käib, lõpeb ise, kui vesi on soe.",
            },
            "auto": {
                "entity": E.DHW_AUTO,
                "name": "Boiler hinna järgi",
                "advice": E.SHADOW_DHW,
                "rule": E.DHW_RULE,
                "title": "Boileri soovitatav siht",
            },
        },
        "air": {
            "title": "Ventilatsioon",
            "mode": E.MODE,
            "modes": vent_modes(),
            "label": E.MODE_LABEL,
            "power": E.VENT_POWER,
            "eco": E.ECO,
            "flow": {"entity": E.FLOW_DOWN, "name": "õhuvool alandatud"},
            "alarms": E.ACTIVE_ALARMS,
            "cells": [
                {"entity": E.SUPPLY, "name": "Tuppa", "decimals": 1, "color": "orange"},
                {"entity": E.EXTRACT, "name": "Toast", "decimals": 1, "color": "green"},
                {"entity": E.FILTER, "name": "Filter", "decimals": 0, "color": "indigo"},
                {
                    "entity": E.RECOVERY,
                    "name": "Tagastab",
                    "decimals": 1,
                    "scale": 0.001,
                    "unit": "kW",
                    "color": "green",
                },
                {"entity": E.VENT_POWER_USE, "name": "Võtab", "decimals": 0, "color": "indigo"},
                {"entity": E.EFFICIENCY, "name": "Kasutegur", "decimals": 0, "color": "green"},
            ],
            "exchanger": {
                "entity": E.EXCHANGER,
                "name": "Soojusvaheti",
                "word": "lahti",
                "decimals": 0,
                "color": "blue",
            },
        },
        "past": [
            trend("toas", "Toas", ("Toas", E.PANEL_TEMP, "orange"), unit="°C"),
            trend(
                "vesi",
                "Küttevesi",
                ("Küttevesi", E.HEATING_WATER, "orange"),
                ("Väljas, pumba andur", E.PUMP_OUTDOOR, "blue"),
                unit="°C",
                start="heating",
            ),
            trend("boiler", "Boiler", ("Boileri vesi", E.BOILER_TEMP, "blue"), unit="°C"),
            {
                "key": "elekter",
                "name": "Elekter",
                "part": {"statistic": E.BOILER_MONTH},
                "consumption": E.CONSUMPTION,
                "price": E.PRICE_STAT,
                "bands": list(E.PRICE_BANDS),
                "since": {"kwh": E.SINCE["parts"], "price": E.SINCE["parts"]},
                "foot": "Boileri elekter. Küte oma elektrit ei mõõda",
            },
            trend("niiskus", "Niiskus", ("Niiskus", E.HUMIDITY, "blue"), unit="%", decimals=0),
            trend(
                "ohk",
                "Õhk",
                ("Tuppa", E.SUPPLY, "orange"),
                ("Toast", E.EXTRACT, "green"),
                ("Väljas", E.OUTDOOR, "blue"),
                unit="°C",
            ),
            trend("filter", "Filter", ("Filter", E.FILTER, "blue"), unit="%"),
            {
                "key": "tasuvus",
                "name": "Tasuvus",
                "since": E.SINCE["parts"],
                "recovered": E.RECOVERED,
                "used": E.VENT_MONTH,
                "heater": E.HEATER_MONTH,
                "price": E.PRICE_STAT,
            },
        ],
    }


def energia():
    """Energia: any period in €, kWh or cents, the price by the hour, who used it, the months."""
    return {
        "consumption": E.CONSUMPTION,
        "cost": E.COST,
        "price_stat": E.PRICE_STAT,
        "since": E.SINCE,
        "bands": list(E.PRICE_BANDS),
        "month": {"entity": E.MONTH},
        "today": {"entity": E.TODAY, "name": "Täna"},
        "yesterday": {"entity": E.YESTERDAY, "name": "Eile"},
        "price": {
            "level": E.PRICE_LEVEL,
            "forecast": E.FORECAST,
            "bands": list(E.PRICE_BANDS),
            "windows": [
                {"entity": E.WASH, "name": "Pesu 4 tundi", "hours": 4},
                {"entity": E.SAUNA, "name": "Saun 2 tundi", "hours": 2},
            ],
            "tomorrow": E.TOMORROW,
            "ready": E.TOMORROW_READY,
        },
        "fresh": E.STALE,
        # the parts with a view of their own today have it in Kliima
        "parts": [
            {k: v for k, v in p.items() if k not in ("icon", "color", "view")}
            | ({"place": "kliima"} if "view" in p else {})
            for p in parts("Soe vesi")
        ],
        "all": {"name": "Kõik mõõtjad", "sub": "HA energiavaade", "path": "/energy"},
    }


def ou(h):
    """Õu: the weather by the hour, the pergola with its two rules, the cameras."""
    return {
        "weather": {
            "entity": E.WEATHER,
            "hours": 14,
            "rain": E.RAIN_NOW,
            "cells": [
                {"entity": E.RAIN_2H, "name": "Kahe tunniga", "color": "blue"},
            ],
        },
        "pergola": {
            "title": "Pergola",
            "roof": E.ROOF,
            "roofName": "Katus",
            "roofs": [
                {"name": n, "tap_action": roof_action(f"cover.{s}_cover")}
                for n, s in (("Ava", "open"), ("Stopp", "stop"), ("Sulge", "close"))
            ],
            "light": {
                "entity": E.PERGOLA_LIGHT,
                "name": "Valgus",
                "aria": "Pergola valgus",
                "tone": E.TONE,
                "tones": list(E.TONES),
            },
            "lightRule": E.LIGHT_AUTO,
            "offAt": E.LIGHT_OFF,
        },
        "rules": [
            {
                "entity": E.ROOF_AUTO,
                "name": "Vihm sulgeb katuse",
                "rule": E.RAIN_RULE,
                "does": "roof",
            },
            {
                "entity": E.LIGHT_AUTO,
                "name": "Õhtune valgus",
                "rule": E.SUNSET_RULE,
                "does": "light",
                "ends": E.LIGHT_OFF,
            },
        ],
        "cameras": {
            "title": "Kaamerad",
            "list": [
                {
                    "entity": cam_sub(slug),
                    "name": n,
                    "tap_action": {"action": "navigate", "navigation_path": path(cam_path(slug))},
                }
                for slug, n in h.cams
            ],
            "detect": [{"entity": cam_detect(slug), "name": n} for slug, n in h.cams],
            "disk": {"entity": E.NVR, "name": "NVR-i ketas", "good": "OK"},
            **(
                {
                    "recordings": {
                        "name": "Salvestised",
                        "sub": "avab NVR-i äpi",
                        "tap_action": {"action": "url", "url_path": h.nvr_app},
                    }
                }
                if h.nvr_app
                else {}
            ),
        },
    }


def car(h):
    """The car's panel, which a tap on the car opens: its lock, what stands open, the tank and the
    service. Every id comes from the house file."""
    c = h.car

    def named(key):
        return [{"entity": e, "name": n} for e, n in c[key]]

    return {
        **{k: c[k] for k in E.CAR_IDS},
        # said on the front page while it stands unlocked at home in these hours
        "late": {"from": 21, "until": 7},
        "shut": named("shut"),
        "warning": {"entity": c["warning"], "good": "no_warning"},
        "checks": [
            {"name": "Rehvid", "list": named("tyres")},
            {"name": "Vedelikud", "list": named("fluids")},
        ],
        "tap_action": {
            "action": "perform-action",
            "perform_action": "lock.lock",
            "target": {"entity_id": c["lock"]},
            "confirmation": {"text": "Kas lukustada auto?"},
        },
    }


def settings(h, old):
    items = system(h)
    return {
        "system": items["items"],
        "updates": items["updates"],
        "path": path("susteem"),
        # a settings page comes back to the panel it was opened from; the old pages are left for good
        "links": [
            {"name": n, "sub": s, "path": path(p), **({"leaves": True} if p == "kodu" else {})}
            for n, s, p in SETTINGS
            if old or p not in OLD_PAGES
        ],
    }


def trial(house, people, model, baked=None, old=False):
    """One panel view holding the house page, its settings linking the pages it replaces while `old`.
    A fresh copy every call."""
    h = E.House(house, people)
    page = {
        "type": "custom:khe-house-page",
        "house": {
            "model": model,
            "views": camera_views(h),
            "stills": camera_stills(h),
            "weather": E.WEATHER,
            "snow": E.SNOW,
            "tufts": False,
            **(baked or {}),
        },
        "front": front(h),
        "toad": toad(h, model),
        "kliima": kliima(),
        "energia": energia(),
        "ou": ou(h),
        "settings": settings(h, old),
        **({"car": car(h)} if h.car else {}),
    }
    view = {
        "title": "Maja",
        "path": "maja",
        "icon": "mdi:home-outline",
        "type": "panel",
        "cards": [page],
    }
    return copy.deepcopy({"title": "Maja", "views": [view]})


def live(house, people, model, baked=None, old=False, view3d=False):
    """The house's own dashboard: the house page first, then the Overview's views it leads to. `old`
    adds the ones it replaced, `view3d` the 3D view, which the demo shows. Without a model there is no page
    to show, so the Overview stands alone. A fresh copy every call."""
    config = overview(house, people, model, baked)
    if model is None:
        return config
    page = trial(house, people, model, baked, old)["views"]
    gone = (() if old else OLD_PAGES) + (() if view3d else (E.HOUSE3D_PATH,))
    config["views"] = [v for v in config["views"] if v["path"] not in gone]
    config["views"][:0] = page
    return config
