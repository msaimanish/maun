from summary import agreement, first_takes, passes, problem_counts, report, usable, waits

def clip(tag="happy", voice="mukul", lang="hi", take=1, problems=(), seconds=1.0):
    return {"tag": tag, "voice": voice, "lang": lang, "take": take, "text": f"<{tag}>x", "problems": list(problems),
            "seconds": seconds, "request_id": f"{tag}-{voice}-{lang}-{take}"}

def test_passes_are_counted_for_each_tag_and_voice():
    rows = [clip(), clip(take=2, problems=["words"]), clip(tag="CRY", voice="simran", problems=["missing_CRY"])]
    assert passes(rows, "tag") == {"happy": (1, 2), "CRY": (0, 1)}
    assert passes(rows, "tag", "voice") == {("happy", "mukul"): (1, 2), ("CRY", "simran"): (0, 1)}

def test_unchecked_clips_are_left_out_instead_of_counted_as_failures():
    assert usable([clip(), clip(take=2, problems=["not_checked"])]) == [clip()]

def test_whispered_words_are_not_blamed_on_the_voice():
    takes = [{"line": "word_5", "take": 1, "problems": ["words", "missing_whisper"]},
             {"line": "word_0", "take": 1, "problems": ["words"]}, {"line": "h1", "take": 1, "problems": ["words"]}]
    assert [t["problems"] for t in usable(takes)] == [["missing_whisper"], [], ["words"]]

def test_only_first_takes_count_towards_first_time_right():
    assert first_takes([clip(problems=["words"]), clip(take=2), clip(tag="sad")]) == (1, 2)

def test_waits_give_the_typical_and_the_slowest():
    assert waits([clip(seconds=s) for s in (0.8, 0.9, 7.0)]) == (0.9, 7.0)

def test_problems_are_counted_by_kind():
    assert problem_counts([clip(problems=["words", "missing_CRY"]), clip(problems=["words"])]) == {"words": 2, "missing_CRY": 1}

def test_agreement_says_which_way_the_checks_were_wrong():
    # (did it pass the checks, did he like it)
    assert agreement([(True, True), (False, False), (True, False), (False, True), (False, True)]) == {
        "agreed": 2, "total": 5, "passed but he disliked it": 1, "failed but he liked it": 2}

def test_the_report_works_before_he_has_rated_anything():
    text = report([clip(), clip(tag="CRY", problems=["missing_CRY"])], [], [], [])
    assert "1 of 2" in text and "No ratings yet" in text

def test_the_last_rating_of_a_clip_is_the_one_that_counts():
    rated = [{**clip(), "feeling": 1}, {**clip(), "feeling": 5}]
    assert "1 of 1" in report([clip()], rated, [], []).split("Automatic checks against")[1]
