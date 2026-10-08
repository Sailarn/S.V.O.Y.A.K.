/** A format-5 `content.xml` using every part of SIGame's schema the game itself ignores
 *  (shared author and source records, sources, publisher, restriction, a question script,
 *  extensions, the host's comments) and the XML a hand-edited pack may hold (comments,
 *  CDATA, entities, an element the schema doesn't know). Nothing in it may be lost. Nothing
 *  between the comment and the root, nor after the root: XML keeps no whitespace there. */
export const EVERYTHING_XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- Written by hand for the editor's tests. --><package name="Everything &amp; more" version="5" id="00000000-1111-2222-3333-444444444444" date="08.10.2026" publisher="Test publisher" difficulty="5" restriction="12+" logo="@logo.png" language="uk-UA" contactUri="https://example.com" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">
  <tags>
    <tag>General</tag>
    <tag>Тест</tag>
  </tags>
  <global>
    <Authors>
      <Author id="a1">
        <Name>Ivan</Name>
        <Surname>Example</Surname>
        <SecondName>Petrovych</SecondName>
        <Country>Ukraine</Country>
        <City>Kyiv</City>
      </Author>
    </Authors>
    <Sources>
      <Source id="s1">
        <Author>Some author</Author>
        <Title>A book</Title>
        <Year>2001</Year>
        <Publish>A publisher</Publish>
        <City>Lviv</City>
      </Source>
    </Sources>
  </global>
  <info>
    <authors>
      <author>@a1</author>
      <author>Plain author</author>
    </authors>
    <sources>
      <source>@s1</source>
    </sources>
    <comments>A pack &lt;for tests&gt;.</comments>
    <extension>{"anything": "kept"}</extension>
  </info>
  <rounds>
    <round name="Round one">
      <info>
        <comments>Round comment</comments>
      </info>
      <themes>
        <theme name="Theme">
          <info>
            <authors>
              <author>Theme author</author>
            </authors>
            <comments>Theme comment</comments>
          </info>
          <questions>
            <question price="100">
              <info>
                <sources>
                  <source>A source</source>
                </sources>
                <showmanComments>Only the host sees this.</showmanComments>
              </info>
              <params>
                <param name="question" type="content">
                  <item>Text with "quotes" &amp; &lt;brackets&gt;</item>
                  <item type="image" isRef="True">picture.png</item>
                  <item type="audio" isRef="True" placement="background" duration="00:00:05" waitForFinish="False">sound.mp3</item>
                </param>
                <param name="answer" type="content">
                  <item type="image" isRef="True">answer.png</item>
                </param>
              </params>
              <right>
                <answer>One</answer>
                <answer>Uno</answer>
              </right>
              <wrong>
                <answer>Two</answer>
              </wrong>
            </question>
            <question price="200" type="secret">
              <params>
                <param name="question" type="content">
                  <item><![CDATA[Raw <b>markup</b> kept]]></item>
                </param>
                <param name="selectionMode">exceptCurrent</param>
                <param name="price" type="numberSet">
                  <numberSet minimum="100" maximum="500" step="100" />
                </param>
              </params>
              <right>
                <answer>Cat</answer>
              </right>
            </question>
            <question price="300" type="custom">
              <script>
                <step type="showContent">
                  <param name="content">question</param>
                </step>
              </script>
              <params>
                <param name="question" type="content">
                  <item>Custom type</item>
                </param>
              </params>
              <right>
                <answer>Yes</answer>
              </right>
              <customElement flag="on">Unknown to the schema, kept anyway</customElement>
            </question>
          </questions>
        </theme>
      </themes>
    </round>
    <round name="Final" type="final">
      <themes>
        <theme name="Final theme">
          <questions>
            <question price="0">
              <params>
                <param name="question" type="content">
                  <item>Final question</item>
                </param>
              </params>
              <right>
                <answer>Final answer</answer>
              </right>
            </question>
          </questions>
        </theme>
      </themes>
    </round>
  </rounds>
  <files>
    <file name="Images/picture.png" hash="AA11" />
    <file name="Audio/sound.mp3" hash="BB22" />
  </files>
</package>`;
