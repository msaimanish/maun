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
