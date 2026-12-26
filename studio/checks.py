"""Decides whether one take of a line is good enough. No network, no sound: only text and scores."""
import re
import unicodedata
from difflib import SequenceMatcher

# Sounds a computer can hear. All but the whisper are YAMNet's own class names.
# YAMNet scored real whispers and shouts from this voice at 0.00, so whispers are judged by how
# little voicing they have (sounds.voiced_share), and shouts are left to a person.
SOUND_CLASSES = {
    "LAUGH": ["Laughter", "Giggle", "Snicker", "Belly laugh", "Chuckle, chortle"],
    "CRY": ["Crying, sobbing", "Whimper", "Wail, moan"],
    "SIGH": ["Sigh"],
    "COUGH": ["Cough"],
    "whisper": ["No voicing"],
}
TAG = re.compile(r"<[^>]*>|\[[^\]]*\]")
TAG_WORDS = {"happy", "sad", "angry", "fear", "confused", "whisper", "shout",
             "laugh", "cry", "sigh", "cough",
             # The same words as a Telugu transcript would spell them.
             "హ్యాపీ", "హ్యాపి", "శాడ్", "సాడ్", "యాంగ్రీ", "యాంగ్రి", "ఆంగ్రీ", "ఫియర్", "కన్ఫ్యూజ్డ్", "కన్ఫ్యూజ్", "విస్పర్", "షౌట్",
             "లాఫ్", "క్రై", "సై", "కాఫ్"}
MIN_WHISPER = 0.5  # real whispers scored 0.65 to 0.90, ordinary speech 0.34 or less
NUKTA = "\u093c"
JOINERS = re.compile("[\u200b-\u200d\ufeff]")  # invisible marks that only change how letters are drawn
TELUGU = re.compile("[\u0c00-\u0c7f]")

def strip_tags(text):
    return " ".join(TAG.sub(" ", text).split())

def _plain(text):
    """Letters, digits and vowel signs only, so punctuation and the nukta dot never count as mistakes."""
    text = unicodedata.normalize("NFD", JOINERS.sub("", strip_tags(text))).replace(NUKTA, "")
    return " ".join("".join(c if unicodedata.category(c)[0] in "LMN" else " " for c in text).lower().split())

def _telugu_sounds(plain):
    """Telugu words join and split freely, and two sounds have two common spellings. None of that is a mistake."""
    return re.sub("మ్(?![క-హ])", "ం", plain).replace("ళ్ల", "ళ్ళ").replace(" ", "")

def word_match(script, heard):
    script, heard = _plain(script), _plain(heard)
    if TELUGU.search(script):
        script, heard = _telugu_sounds(script), _telugu_sounds(heard)
    return SequenceMatcher(None, script, heard, autojunk=False).ratio()

def leaked_tag(heard, script=""):
    """A tag was read aloud. "You want to laugh" is fine if the line says so."""
    return bool({_plain(w) for w in TAG_WORDS} & set(_plain(heard).split()) - set(_plain(script).split()))

def expected_sounds(script):
    return [name for name in (t.strip("<>[]") for t in TAG.findall(script)) if name in SOUND_CLASSES]

def judge(script, heard, sound_scores, min_words=0.85, min_sound=0.10):
    """Lists the problems with a take. An empty list means it's clean."""
    problems = []
    if word_match(script, heard) < min_words:
        problems.append("words")
    if leaked_tag(heard, script):
        problems.append("tag_read_aloud")
    for sound in expected_sounds(script):
        enough = MIN_WHISPER if sound == "whisper" else min_sound
        if max(sound_scores.get(c, 0) for c in SOUND_CLASSES[sound]) < enough:
            problems.append(f"missing_{sound}")
    return problems

def needs_another(results, limit=3):
    return len(results) < limit and [] not in results
