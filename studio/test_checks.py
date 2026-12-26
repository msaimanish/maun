from checks import expected_sounds, judge, leaked_tag, needs_another, strip_tags, word_match

LINE = "<happy>तुम बोल पड़े! [LAUGH]"

def test_tags_are_removed_before_comparing():
    assert strip_tags(LINE) == "तुम बोल पड़े!"
    assert word_match(LINE, "तुम बोल पडे") > 0.95      # dot under ड़ ignored
    assert word_match(LINE, "चाँद निकल आया") < 0.6

def test_a_tag_read_aloud_is_caught():
    assert leaked_tag("happy तुम बोल पड़े")
    assert not leaked_tag("तुम बोल पड़े")

def test_only_sounds_a_classifier_can_hear_are_expected():
    assert expected_sounds(LINE) == ["LAUGH"]
    assert expected_sounds("<whisper>श्श्श") == ["whisper"]
    assert expected_sounds("<sad>माया मर गई।") == []

def test_judge_names_each_problem():
    assert judge(LINE, "तुम बोल पड़े", {"Laughter": 0.6}) == []
    assert judge(LINE, "तुम बोल पड़े", {"Speech": 0.9}) == ["missing_LAUGH"]
    assert judge(LINE, "laugh चाँद", {}) == ["words", "tag_read_aloud", "missing_LAUGH"]

def test_stop_at_the_first_clean_take():
    assert needs_another([]) and needs_another([["words"]])
    assert not needs_another([["words"], []])
    assert not needs_another([["words"], ["words"], ["words"]])

def test_whispers_are_judged_by_voicing_because_yamnet_misses_them():
    line, heard = "<whisper>राजा... तुम्हारे पीछे कौन है?", "राजा तुम्हारे पीछे कौन है"
    assert judge(line, heard, {"No voicing": 0.9, "Whispering": 0.0}) == []
    assert judge(line, heard, {"No voicing": 0.2}) == ["missing_whisper"]

def test_shouts_are_left_to_a_person():
    assert expected_sounds("<shout>जवाब दो, विक्रम!") == []

def test_a_tag_word_that_belongs_to_the_line_is_not_a_leak():
    line = "<happy>You want to laugh, don't you? [LAUGH] Go on."
    assert not leaked_tag("You want to laugh, don't you? Go on.", line)
    assert leaked_tag("Happy. You want to laugh, don't you?", line)

WARNING = "<angry>కానీ చీకట్లో మీరా తలలు మార్చేసింది! ఇప్పుడు ఎవరు ఎవరు?"

def test_telugu_words_may_be_joined_or_split_differently():
    assert word_match("వాడు ఏమి అన్నాడు? నాకు చెప్పు.", "వాడు ఏమిఅన్నాడు నాకుచెప్పు") == 1
    assert judge(WARNING, "కానీ చీకట్లో మీరా తల లు మార్చే సింది ఇప్పుడు ఎవరుఎవరు", {}) == []

def test_telugu_spelling_that_sounds_the_same_is_not_a_mistake():
    assert word_match("విక్రమ్\u200c! మళ్ళీ వచ్చావా?", "విక్రం మళ్లీ వచ్చావా") == 1       # a hidden joiner, మ్ or ం, ళ్ళ or ళ్ల
    assert word_match("కై", "క\u0c46\u0c56") == 1                                       # one vowel sign, or its two halves
    assert word_match("అమ్మ", "అమ") < 1                                                # a doubled letter still counts

def test_wrong_telugu_is_caught():
    assert judge(WARNING, "కానీ చీకట్లో మీరా ఇంటికి వెళ్ళిపోయింది", {}) == ["words"]
    assert judge(WARNING, "कानी चीकट्लो मीरा तललु मार्चेसिंदि", {}) == ["words"]
    assert judge(WARNING, "కానీ చీకట్లో మీరా", {}) == ["words"]                             # cut off
    assert judge(WARNING, "", {}) == ["words"]
    assert judge("<whisper>పాట... పాట.", "బాట. బాట.", {"No voicing": 0.9}) == ["words"]
    assert judge("<whisper>పాట... పాట.", "పాట, పాట.", {"No voicing": 0.9}) == []

def test_a_tag_read_aloud_is_caught_in_telugu_letters_too():
    assert leaked_tag("యాంగ్రీ కానీ చీకట్లో మీరా తలలు మార్చేసింది", WARNING)
    assert leaked_tag("angry కానీ చీకట్లో మీరా తలలు మార్చేసింది", WARNING)
    assert leaked_tag("విస్పర్\u200c రాజా", "<whisper>రాజా")
    assert not leaked_tag("కానీ చీకట్లో మీరా తలలు మార్చేసింది", WARNING)

def test_telugu_laughs_and_whispers_are_checked_like_the_others():
    line, heard = "<happy>నవ్వాలని ఉందా? [LAUGH] నవ్వు.", "నవ్వాలనుందా నవ్వు"
    assert judge(line, heard, {"Laughter": 0.6}) == []
    assert judge(line, heard, {}) == ["missing_LAUGH"]
    assert judge("<whisper>రాజా... నీ వెనుక ఎవరు?", "రాజా నీ వెనక ఎవరు", {"No voicing": 0.2}) == ["missing_whisper"]
