"""Putting parts down by voice: "on the bench" must never be read as "switch on" (found while recording a demo)."""
import pytest

from app.tests.test_languages import ask

LAB = dict(world_id="science-lab", route="/science/electricity", available_controls=["lab.switch", "lab.connect", "lab.disconnect", "lab.pick", "lab.place", "lab.undo", "lab.reset", "lab.status", "lab.demo"])
PARTS = ("battery", "switch", "bulb")


def did(text, **kw):
    return [(a.control_id, a.value) for a in ask(text, **{**LAB, **kw}).actions]


@pytest.mark.parametrize("part", PARTS)
@pytest.mark.parametrize("form", [
    "Place the {} on the bench", "Place the {} on the bench, please", "Put the {} on the bench", "Please put the {} on the table", "place {} on the bench", "put my {} on the table",
    "Put the {} onto the bench", "Set the {} on the bench", "Set the {} down on the table", "Can you place the {} on the electricity bench", "Place the {} on top of the bench",
    "Lay the {} on the bench", "Leave the {} on the bench", "Drop the {} on the bench", "Keep the {} on the table", "Now place the {} on the bench.", "Place the {} here", "Put the {} down",
    "{} ko bench par rakho", "{} ko mez par rakh do", "{} bench pe rakho please"])
def test_placing_a_part_places_it(form, part):
    assert did(form.format(part)) == [("lab.place", None)]


@pytest.mark.parametrize("text", ["Put the light bulb on the bench", "Place it on the bench", "put it down", "बल्ब को बेंच पर रखो", "स्विच को मेज पर रखो", "बैटरी को टेबल पर रखिए",
                                  "ಬಲ್ಬ್ ಅನ್ನು ಬೆಂಚ್ ಮೇಲೆ ಇಡಿ", "ಸ್ವಿಚ್ ಅನ್ನು ಮೇಜಿನ ಮೇಲೆ ಇಡಿ", "பல்பை மேசையில் வை", "சுவிட்சை மேசையில் வை", "பல்பை மேசையில் போடு", "బల్బును బల్ల మీద పెట్టు", "స్విచ్‌ను బల్ల మీద ఉంచు"])
def test_placing_in_other_words(text):
    assert did(text) == [("lab.place", None)]


@pytest.mark.parametrize("part", PARTS)
@pytest.mark.parametrize("form", ["Pick up the {}", "Pick up the {} on the shelf", "Grab the {} from the shelf", "Lift the {} off the shelf", "Please pick up the {} on the table"])
def test_picking_up_is_still_picking_up(form, part):
    assert did(form.format(part)) == [("lab.pick", part)]


@pytest.mark.parametrize("text,value", [
    ("close the switch", "close"), ("open the switch", "open"), ("turn on the switch", "close"), ("turn the switch on", "close"), ("switch on the bulb", "close"), ("turn on the light", "close"),
    ("put the light on", "close"), ("turn off the bulb", "open"), ("switch off the light", "open"), ("turn the bulb off", "open"), ("close the switch on the bench", "close"),
    ("open the switch on the table", "open"), ("turn on the bulb on the bench", "close"), ("turn off the bulb on the bench", "open"), ("switch chalu karo", "close"), ("बल्ब जलाओ", "close"), ("स्विच खोलो", "open"),
    ("சுவிட்சை போடு", "close"), ("సుయిచ్ వేయి", "close")])
def test_real_switch_commands_still_work(text, value):
    assert did(text) == [("lab.switch", value)]


@pytest.mark.parametrize("text", [
    "Why is the bulb on the bench?", "What is the switch on the bench for?", "Don't place the bulb on the bench", "Do not put the switch on the table", "The bulb is on the bench", "The switch on the bench is open because the circuit is not complete",
    "What happens if I place the bulb on the bench?", "बल्ब को बेंच पर मत रखो", "bulb ko bench par mat rakho"])
def test_questions_statements_and_negations_move_nothing(text):
    assert not [a for a in did(text) if a[0]]


@pytest.mark.parametrize("text", ["connect the switch to the bulb on the bench", "take me to the electricity bench", "connect battery positive to the left terminal of the switch on the bench"])
def test_neighbours_never_operate_the_switch_or_place(text):
    assert not {"lab.switch", "lab.place"} & {a[0] for a in did(text)}


# ---- words Chrome's recogniser really wrote for spoken lab commands (recorded on 30 November 2026)
@pytest.mark.parametrize("text,params", [
    ("connect the right terminal of this which to the left terminal of the ball", {"from": "switch.b", "to": "bulb.a"}),
    ("connect the right terminal of the switch to the left terminal of the bob", {"from": "switch.b", "to": "bulb.a"}),
    ("connect the right terminal of the light bulbs to the battery negative terminal", {"from": "bulb.b", "to": "battery.neg"}),
    ("connect the right terminal of the white ball to the battery negative terminal please", {"from": "bulb.b", "to": "battery.neg"})])
def test_misheard_wiring_is_understood(text, params):
    assert [(a.control_id, a.params) for a in ask(text, **LAB).actions] == [("lab.connect", params)]


@pytest.mark.parametrize("text,want", [("place the bob on the bench", ("lab.place", None)), ("pick up the light bob", ("lab.pick", "bulb")), ("pick up this which", ("lab.pick", "switch")), ("now place this which on the bench", ("lab.place", None))])
def test_misheard_parts_are_understood(text, want):
    assert did(text) == [want]


def test_misheard_answer_to_a_question_fills_the_wire():
    p = ask("connect the right terminal of this which", **LAB).pending_action
    assert p and p.params == {"from": "switch.b"}
    r = ask("to the light bulbs left terminal please", **LAB, pending_action=p)
    assert [a.params for a in r.actions] == [{"from": "switch.b", "to": "bulb.a"}]


@pytest.mark.parametrize("text", ["what is a ball?", "don't connect this which to the ball", "do not place the bob on the bench", "which terminal is positive?"])
def test_mishearing_rules_never_cause_an_action(text):
    assert not did(text)


def test_other_worlds_are_untouched():
    assert ask("place the ball", world_id="sanchi", route="/history/india?site=sanchi").actions == []
