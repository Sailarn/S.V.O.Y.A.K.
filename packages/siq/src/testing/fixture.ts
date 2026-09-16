/** A hand-written pack that exercises every shape the real ones contain: all six question
 *  types, a complicated answer, lettered options, background audio, a host's line, an
 *  escaped file name, a Cyrillic file name, a host-named price and a final round.
 *
 *  Invented questions on purpose — the repo goes public, so no one's real pack ships in it. */
export const SAMPLE_PACK_XML = `<?xml version="1.0" encoding="utf-8"?>
<package name="Sample pack" version="5" id="11111111-2222-3333-4444-555555555555" date="01.09.2026" difficulty="5" language="uk-UA" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">
  <tags>
    <tag>General knowledge</tag>
  </tags>
  <info>
    <authors>
      <author>Sample author</author>
    </authors>
    <comments>A pack written for tests.</comments>
  </info>
  <files>
    <file name="Images/i%20(1).jpg" hash="AA11" />
    <file name="Audio/theme.mp3" hash="BB22" />
    <file name="Video/відповідь.mp4" hash="CC33" />
    <file name="Images/unused.png" hash="DD44" />
  </files>
  <rounds>
    <round name="1">
      <themes>
        <theme name="Cinema">
          <info>
            <comments>Films everyone has seen.</comments>
          </info>
          <questions>
            <question price="100">
              <params>
                <param name="question" type="content">
                  <item>Which film opens with a spinning top?</item>
                </param>
              </params>
              <right>
                <answer>Inception</answer>
              </right>
              <wrong>
                <answer>Tenet</answer>
              </wrong>
            </question>
            <question price="200">
              <info>
                <comments>Show the still before reading.</comments>
              </info>
              <params>
                <param name="question" type="content">
                  <item type="image" isRef="True">i (1).jpg</item>
                  <item type="audio" isRef="True" placement="background" waitForFinish="False">theme.mp3</item>
                </param>
              </params>
              <right>
                <answer>Alien</answer>
              </right>
            </question>
            <question price="300" type="secret">
              <params>
                <param name="question" type="content">
                  <item placement="replic">Hand this one to someone else.</item>
                </param>
                <param name="selectionMode">exceptCurrent</param>
                <param name="price" type="numberSet">
                  <numberSet minimum="0" maximum="0" step="0" />
                </param>
                <param name="theme" />
              </params>
              <right>
                <answer>Casablanca</answer>
              </right>
            </question>
            <question price="400" type="noRisk">
              <params>
                <param name="question" type="content">
                  <item>What happens next?</item>
                </param>
                <param name="answer" type="content">
                  <item placement="replic">The cat wins.</item>
                  <item type="video" isRef="True">відповідь.mp4</item>
                </param>
              </params>
              <right>
                <answer />
              </right>
            </question>
            <question price="500" type="forAll">
              <params>
                <param name="question" type="content">
                  <item>Everyone answers this one.</item>
                  <item type="image">https://example.com/from-the-internet.jpg</item>
                </param>
              </params>
              <right>
                <answer>42</answer>
              </right>
            </question>
          </questions>
        </theme>
        <theme name="Music">
          <questions>
            <question price="100" type="stake">
              <params>
                <param name="question" type="content">
                  <item>Who recorded Kind of Blue?</item>
                </param>
                <param name="price" type="numberSet">
                  <numberSet minimum="100" maximum="1000" step="100" />
                </param>
              </params>
              <right>
                <answer>Miles Davis</answer>
              </right>
            </question>
            <question price="200" type="stakeAll">
              <params>
                <param name="question" type="content">
                  <item>Name the missing file's song.</item>
                  <item type="image" isRef="True">gone.jpg</item>
                </param>
              </params>
              <right>
                <answer>Anything</answer>
              </right>
            </question>
            <question price="300">
              <params>
                <param name="question" type="content">
                  <item>Which instrument has strings?</item>
                </param>
                <param name="answerType">select</param>
                <param name="answerOptions" type="group">
                  <param name="A" type="content">
                    <item>Cello</item>
                  </param>
                  <param name="B" type="content">
                    <item>Flute</item>
                  </param>
                  <param name="C" type="content">
                    <item>Drum</item>
                  </param>
                </param>
              </params>
              <right>
                <answer>A</answer>
              </right>
            </question>
          </questions>
        </theme>
      </themes>
    </round>
    <round name="FINAL" type="final">
      <themes>
        <theme name="History">
          <questions>
            <question price="0">
              <params>
                <param name="question" type="content">
                  <item>In which year did the Berlin Wall fall?</item>
                </param>
              </params>
              <right>
                <answer>1989</answer>
              </right>
            </question>
          </questions>
        </theme>
      </themes>
    </round>
  </rounds>
</package>
`;

/** The archive's own entry names: escaped, and in a different order than the manifest. */
export const SAMPLE_ENTRIES = [
  'content.xml',
  'Images/i%20(1).jpg',
  'Audio/theme.mp3',
  'Video/%D0%B2%D1%96%D0%B4%D0%BF%D0%BE%D0%B2%D1%96%D0%B4%D1%8C.mp4',
  'Images/unused.png',
];
