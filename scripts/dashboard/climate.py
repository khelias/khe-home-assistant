"""Climate views in A3's look: Soojuspump and Ventilatsioon (ADR-011, ADR-020) and Pergola (ADR-014)."""

from . import entities as E
from .primitives import (
    BACKGROUND,
    COLUMNS,
    MEAN,
    band,
    boost_tiles,
    card,
    full,
    heading,
    pergola_light_tile,
    roof_action,
    section,
    settings_row,
    tile,
    vent_tile,
    wide,
)

ON = {"state": "on"}


# the counters and the price by the hour, where a view's period begins (ADR-020)
PARTS = {"since": E.SINCE["parts"]}


def span():
    """The period's buttons across the page, over the cards that follow it."""
    return band([card("span-card", **PARTS, grid_options={"columns": "full"})])


def trend(title, *series, unit, since="readings", decimals=1):
    """A section of a heading and the trend of one to three (name, statistic, color)."""
    return section(
        [
            heading(title),
            card(
                "trend-card",
                title=title,
                since=E.SINCE[since],
                unit=unit,
                decimals=decimals,
                series=[{"name": n, "statistic": s, "color": c} for n, s, c in series],
                grid_options={"columns": "full"},
            ),
        ]
    )


def soojuspump():
    """Soojuspump: the status, the room with the shift, the boiler with the boosts, the price control
    and the settings row now, then over the page's period the room, the heating water, the boiler
    and its electricity."""
    faults = [{"entity": e, "name": n} for e, n in E.FAULTS if e in (E.HEATING_FAULT, E.TANK_FAULT)]
    boosts = [
        wide({**t, "state_text": "Käib, lõpeb ise, kui vesi on soe" if t["active"] else "Väljas"})
        for t in boost_tiles()
    ]
    return {
        "title": "Soojuspump",
        "path": "soojuspump",
        "icon": "mdi:heat-pump",
        "type": "sections",
        "max_columns": COLUMNS,
        "background": BACKGROUND,
        "sections": [
            band(
                [
                    card(
                        "chips-card",
                        style="a3",
                        title="Soojuspump",
                        faults=faults,
                        status={
                            "entity": E.HEATING,
                            "ok": "Korras, küte ja boiler töötavad",
                            "off": "Küte väljas",
                        },
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
            section(
                [
                    heading("Küte"),
                    card(
                        "reading-card",
                        label="Sees",
                        entity=E.PANEL_TEMP,
                        decimals=1,
                        color="orange",
                        chip={
                            "entity": E.HEATING,
                            "on": "Küte sees",
                            "off": "Küte väljas",
                            "fault": E.HEATING_FAULT,
                            "fault_text": "Küte seisab",
                        },
                        cells=[
                            {
                                "entity": E.HEATING_WATER,
                                "name": "Küttevesi",
                                "caption": "pumbast välja",
                                "color": "heat",
                                "history": MEAN,
                            },
                            {
                                "entity": E.PUMP_OUTDOOR,
                                "name": "Väljas",
                                "caption": "pumba andur",
                                "color": "teal",
                                "history": MEAN,
                            },
                        ],
                        stepper={"entity": E.SHIFT_BASE, "name": "Küttevee nihe"},
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
            section(
                [
                    heading("Soe vesi"),
                    card(
                        "reading-card",
                        label="Boileris",
                        entity=E.BOILER_TEMP,
                        decimals=0,
                        color="blue",
                        note={
                            "target": {
                                "entity": E.DHW,
                                "attribute": "temperature",
                                "floor": E.DHW_FLOOR,
                            }
                        },
                        grid_options={"columns": "full"},
                    ),
                    *boosts,
                ]
            ),
            section(
                [
                    heading("Hinnajuhtimine"),
                    wide(
                        tile(
                            E.HEAT_AUTO,
                            "Küte hinna järgi",
                            icon="thermometer",
                            color="orange",
                            switch=True,
                            state_text=[
                                {"entity": E.SHADOW_OFFSET, "label": "Nihe"},
                                {"entity": E.SHADOW_OFFSET, "attribute": "pohjus"},
                            ],
                            history={
                                "entity": E.SHADOW_OFFSET,
                                **MEAN,
                                "unit": "°C",
                                "title": "Kütte soovitatav nihe",
                            },
                        )
                    ),
                    wide(
                        tile(
                            E.DHW_AUTO,
                            "Boiler hinna järgi",
                            icon="drop",
                            color="blue",
                            switch=True,
                            state_text=[
                                {"entity": E.SHADOW_DHW, "label": "Siht"},
                                {"entity": E.SHADOW_DHW, "attribute": "reziim"},
                                when(E.DHW_RULE, "viimati", ON, attribute="last_triggered"),
                            ],
                            history={
                                "entity": E.SHADOW_DHW,
                                **MEAN,
                                "unit": "°C",
                                "title": "Boileri soovitatav siht",
                            },
                        )
                    ),
                    full(
                        settings_row(
                            E.HEATING,
                            "Režiim, boileri siht, teavitused",
                            "/lovelace/soojuspump-seaded",
                        )
                    ),
                ],
                span=2,
            ),
            span(),
            trend("Toas", ("Toas", E.PANEL_TEMP, "orange"), unit="°C"),
            trend(
                "Küttevesi ja väljas",
                ("Küttevesi", E.HEATING_WATER, "heat"),
                ("Väljas", E.PUMP_OUTDOOR, "teal"),
                unit="°C",
                since="heating",
            ),
            trend("Boileri vesi", ("Boileri vesi", E.BOILER_TEMP, "blue"), unit="°C"),
            section(
                [
                    heading("Boileri elekter", "/lovelace/energia"),
                    card(
                        "period-card",
                        part={"statistic": E.BOILER_MONTH},
                        consumption=E.CONSUMPTION,
                        price=E.PRICE_STAT,
                        bands=E.PRICE_BANDS,
                        since={"kwh": E.SINCE["parts"], "price": E.SINCE["parts"]},
                        foot="Küte oma elektrit ei mõõda",
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
        ],
    }


def vent_cell(entity, name, caption, **kw):
    """A reading card's cell that opens its hourly means."""
    return {
        "entity": entity,
        "name": name,
        "caption": caption,
        "color": "teal",
        "history": MEAN,
        **kw,
    }


def ventilatsioon():
    """Ventilatsioon: the status, the modes, the unit's alarms, the settings row, the room air and the
    unit now, then over the page's period the humidity, the air, whether the unit pays for itself
    and the filter."""
    faults = [{"entity": e, "name": n} for e, n in E.FAULTS if e in (E.VENT_FAULT, E.VENT_WARNING)]
    return {
        "title": "Ventilatsioon",
        "path": "ventilatsioon",
        "icon": "mdi:fan",
        "type": "sections",
        "max_columns": COLUMNS,
        "background": BACKGROUND,
        "sections": [
            band(
                [
                    card(
                        "chips-card",
                        style="a3",
                        title="Ventilatsioon",
                        faults=faults,
                        notes=[{"entity": E.FLOW_DOWN, "name": "Õhuvool alandatud", "icon": "fan"}],
                        status={
                            "entity": E.VENT_POWER,
                            "ok": "Korras, vigu ega hoiatusi pole",
                            "off": "Seade väljas",
                        },
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
            section(
                [
                    heading("Juhtimine"),
                    full(vent_tile([{"entity": E.MODE_LABEL}, {"entity": E.ECO, "label": "ECO"}])),
                    full(
                        tile(
                            E.ACTIVE_ALARMS,
                            "Aktiivsed alarmid",
                            icon="alert",
                            color="red",
                            active=["*"],
                            visibility=[
                                {"condition": "state", "entity": E.ACTIVE_ALARMS, "state_not": ""}
                            ],
                        )
                    ),
                    full(
                        settings_row(
                            E.MODE,
                            "Ajakava, ECO, kamin, eemal",
                            "/lovelace/komfovent-seaded",
                        )
                    ),
                ],
                span=2,
            ),
            section(
                [
                    heading("Toaõhk"),
                    card(
                        "reading-card",
                        label="Niiskus",
                        entity=E.HUMIDITY,
                        decimals=0,
                        color="teal",
                        cells=[
                            vent_cell(E.SUPPLY, "Tuppa", "sissepuhe", decimals=1),
                            vent_cell(E.EXTRACT, "Toast", "väljatõmme", decimals=1),
                            vent_cell(E.OUTDOOR, "Väljas", "välisõhk", decimals=1),
                        ],
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
            section(
                [
                    heading("Seade"),
                    card(
                        "reading-card",
                        label="Kasutegur",
                        entity=E.EFFICIENCY,
                        decimals=0,
                        note={"text": "soojusvaheti"},
                        meter={
                            "entity": E.FILTER,
                            "name": "Filter",
                            "note": "ummistunud",
                            "max": 100,
                        },
                        cells=[
                            vent_cell(
                                E.RECOVERY,
                                "Tagastab",
                                "soojust praegu",
                                scale=0.001,
                                unit="kW",
                                decimals=1,
                                color="green",
                            ),
                            vent_cell(E.VENT_POWER_USE, "Võtab", "elektrit praegu", color="indigo"),
                            vent_cell(E.EXCHANGER, "Vaheti", "lahti", color="blue"),
                        ],
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
            span(),
            trend("Niiskus", ("Niiskus", E.HUMIDITY, "teal"), unit="%", decimals=0),
            trend(
                "Õhk",
                ("Tuppa", E.SUPPLY, "orange"),
                ("Toast", E.EXTRACT, "green"),
                ("Väljas", E.OUTDOOR, "teal"),
                unit="°C",
            ),
            section(
                [
                    heading("Kas tasub end ära"),
                    card(
                        "payback-card",
                        **PARTS,
                        recovered=E.RECOVERED,
                        used=E.VENT_MONTH,
                        heater=E.HEATER_MONTH,
                        price=E.PRICE_STAT,
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
            trend("Filter", ("Filter", E.FILTER, "indigo"), unit="%"),
        ],
    }


def when(entity, label, *conditions, attribute=None):
    """A tile's second-line part: a moment of `entity` (its state, or `attribute`) in HA's zone
    after `label`, shown while each condition holds."""
    p = {"entity": entity, "format": "when", "label": label, "if": list(conditions)}
    return {**p, "attribute": attribute} if attribute else p


def rain_cell(entity, name, decimals=1, **kw):
    """A forecast card's cell that opens its hourly means."""
    return {"entity": entity, "name": name, "decimals": decimals, "history": MEAN, **kw}


def pergola():
    """Pergola: whether it rains, the roof's three commands, the light with its tone, the next
    hours' forecast with the rain and the outdoor temperature, the two rules with their switches
    and when they last acted, and the settings row."""
    return {
        "title": "Pergola",
        "path": "pergola",
        "icon": "mdi:awning-outline",
        "type": "sections",
        "max_columns": COLUMNS,
        "background": BACKGROUND,
        "sections": [
            band(
                [
                    card(
                        "chips-card",
                        style="a3",
                        title="Pergola",
                        status={"entity": E.RAIN_NOW, "above": 0, "on": "Sajab", "ok": "Kuiv"},
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
            section(
                [
                    heading("Juhtimine"),
                    wide(
                        tile(
                            E.ROOF,
                            "Katus",
                            icon="roof",
                            color="teal",
                            active=[],
                            state_text="Poole peal peata Stopiga · asend pole teada",
                            modes=[
                                {"name": "Ava", "tap_action": roof_action("cover.open_cover")},
                                {"name": "Stopp", "tap_action": roof_action("cover.stop_cover")},
                                {"name": "Sulge", "tap_action": roof_action("cover.close_cover")},
                            ],
                        )
                    ),
                    pergola_light_tile(
                        "Valgus",
                        modes_entity=E.TONE,
                        modes=[{"name": t, "option": t} for t in E.TONES],
                        state_text=[
                            when(E.LIGHT_OFF, "kustub", ON, {**ON, "entity": E.LIGHT_AUTO})
                        ],
                    ),
                ]
            ),
            section(
                [
                    heading("Ilm"),
                    card(
                        "forecast-card",
                        entity=E.WEATHER,
                        hours=14,
                        cells=[
                            rain_cell(
                                E.RAIN_NOW,
                                "Praegu",
                                color="blue",
                                note_above={"value": 0, "above": "sajab", "below": "ei saja"},
                            ),
                            rain_cell(E.RAIN_2H, "Kahe tunniga", color="blue", caption="sademeid"),
                            rain_cell(E.OUTDOOR, "Väljas", color="teal", caption="maja juures"),
                        ],
                        grid_options={"columns": "full"},
                    ),
                ],
                span=2,
            ),
            section(
                [
                    heading("Mida see ise teeb"),
                    wide(
                        tile(
                            E.ROOF_AUTO,
                            "Vihm sulgeb katuse",
                            icon="rain",
                            color="blue",
                            switch=True,
                            state_text=[
                                when(E.RAIN_RULE, "viimati", ON, attribute="last_triggered")
                            ],
                        )
                    ),
                    wide(
                        tile(
                            E.LIGHT_AUTO,
                            "Õhtune valgus",
                            icon="sunset",
                            color="orange",
                            switch=True,
                            state_text=[
                                when(E.SUNSET_RULE, "süttis", ON, attribute="last_triggered"),
                                when(E.LIGHT_OFF, "kustub", ON),
                            ],
                        )
                    ),
                    settings_row(
                        E.ROOF_AUTO,
                        "Pooled eraldi, vihmateade, õhtune valgus",
                        "/lovelace/pergola-seaded",
                    ),
                ]
            ),
        ],
    }
