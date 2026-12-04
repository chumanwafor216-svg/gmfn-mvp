from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_SECTION
from docx.shared import Inches, Pt
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pathlib import Path


OUT_DIR = Path("deliverables/pastor_mystics_church")
OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_PATH = OUT_DIR / "GSN_Pastor_Mystics_Church_Discovery_Talk_2026-09-22.docx"


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_border(cell, color="D9D9D9", size="6"):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = "w:{}".format(edge)
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), size)
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def add_heading(doc, text, level=1):
    paragraph = doc.add_heading(text, level=level)
    for run in paragraph.runs:
        run.font.color.rgb = None
        run.font.name = "Arial"
    return paragraph


def add_body(doc, text, bold_lead=None):
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.space_after = Pt(7)
    paragraph.paragraph_format.line_spacing = 1.08
    if bold_lead:
        lead = paragraph.add_run(bold_lead)
        lead.bold = True
        lead.font.name = "Arial"
        lead.font.size = Pt(10.5)
    run = paragraph.add_run(text)
    run.font.name = "Arial"
    run.font.size = Pt(10.5)
    return paragraph


def add_bullet(doc, text):
    paragraph = doc.add_paragraph(style="List Bullet")
    paragraph.paragraph_format.space_after = Pt(3)
    run = paragraph.add_run(text)
    run.font.name = "Arial"
    run.font.size = Pt(10.5)
    return paragraph


def add_script_line(doc, text):
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.left_indent = Inches(0.25)
    paragraph.paragraph_format.space_after = Pt(6)
    paragraph.paragraph_format.line_spacing = 1.08
    run = paragraph.add_run(text)
    run.font.name = "Arial"
    run.font.size = Pt(10.5)
    return paragraph


def build_doc():
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.75)
    section.bottom_margin = Inches(0.75)
    section.left_margin = Inches(0.8)
    section.right_margin = Inches(0.8)

    styles = doc.styles
    styles["Normal"].font.name = "Arial"
    styles["Normal"].font.size = Pt(10.5)
    styles["Title"].font.name = "Arial"
    styles["Title"].font.size = Pt(18)
    styles["Title"].font.bold = True
    styles["Heading 1"].font.name = "Arial"
    styles["Heading 1"].font.size = Pt(13)
    styles["Heading 1"].font.bold = True
    styles["Heading 2"].font.name = "Arial"
    styles["Heading 2"].font.size = Pt(11.5)
    styles["Heading 2"].font.bold = True

    title = doc.add_paragraph(style="Title")
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.add_run("GSN Discovery Talk For Pastor Mystics Church")

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.paragraph_format.space_after = Pt(14)
    run = subtitle.add_run("Speaking guide for the pastors meeting")
    run.font.name = "Arial"
    run.font.size = Pt(11)
    run.italic = True

    add_body(
        doc,
        "Use this as a speaking guide, not as a script to read word for word. "
        "The aim is to start from the church's real bottlenecks, let the pastors "
        "speak, and then show how GSN can help the church organise communication, "
        "support, participation, member visibility and TrustSlip evidence.",
    )

    add_heading(doc, "Opening", 1)
    add_script_line(
        doc,
        "Good evening everyone, and thank you for giving me the opportunity to be here.",
    )
    add_script_line(
        doc,
        "My name is Chukwuma Nwafor, founder of Global Support Network, or GSN.",
    )
    add_script_line(
        doc,
        "Today is not a sales presentation. It is a customer discovery and product discovery conversation. "
        "I want to understand how your church community currently communicates, organises people, follows up "
        "with members, records participation, and supports one another.",
    )
    add_script_line(
        doc,
        "This work is being developed with guidance from Robert Gordon University and Business Gateway as part "
        "of my business development journey.",
    )

    add_heading(doc, "Start From The Bottlenecks", 1)
    add_script_line(
        doc,
        "From the early conversation with your leader, a few bottlenecks have already been mentioned. The first one "
        "is communication, especially around WhatsApp: messages are many, information gets scattered, leaders may "
        "not know who has seen what, who is coming, who needs follow-up, or what action has actually been taken.",
    )
    add_script_line(
        doc,
        "Before I explain GSN, I want to ask: does this resonate with your own experience in the church?",
    )
    add_body(
        doc,
        "Pause here. Look around the room. Give people time to agree, disagree or add their own examples.",
        bold_lead="Facilitator note: ",
    )

    add_heading(doc, "Questions To Ask The Pastors", 1)
    add_body(
        doc,
        "After they respond to the communication point, open the wider discovery conversation.",
    )
    add_script_line(
        doc,
        "Apart from WhatsApp communication, what other bottlenecks do you experience when organising the church community?",
    )
    add_body(doc, "Prompt them with examples only if the room is quiet:")
    for item in [
        "planning meetings and events",
        "knowing who will attend",
        "following up with members",
        "recording attendance",
        "knowing who needs support",
        "knowing what members can offer",
        "keeping useful church information from being lost",
        "preparing end-of-month, quarterly or yearly summaries",
        "handing over information when leaders change",
    ]:
        add_bullet(doc, item)
    add_script_line(
        doc,
        "If a technology could help reduce one of these problems, which one would matter most to you?",
    )

    add_heading(doc, "Bridge Into GSN", 1)
    add_script_line(
        doc,
        "Thank you. What I am hearing is that the church already creates value every week. People attend. People serve. "
        "People contribute. People help. People communicate. People give time. People carry responsibilities. But much "
        "of that value is not properly organised, recorded, or easy to use later.",
    )
    add_script_line(
        doc,
        "This is where GSN comes in.",
    )
    add_script_line(
        doc,
        "GSN is community trust infrastructure. It helps communities like churches organise communication, participation, "
        "support, member activity, and trust evidence in one structured place.",
    )
    add_script_line(
        doc,
        "The important thing is this: GSN is not trying to replace the church. It is trying to help the church preserve "
        "the value the church is already creating.",
    )

    add_heading(doc, "The Three Simple Parts Of GSN", 1)
    table = doc.add_table(rows=1, cols=2)
    table.autofit = False
    table.columns[0].width = Inches(1.8)
    table.columns[1].width = Inches(4.7)
    hdr = table.rows[0].cells
    hdr[0].text = "Part"
    hdr[1].text = "Simple explanation"
    for cell in hdr:
        set_cell_shading(cell, "1F4E79")
        set_cell_border(cell)
        for paragraph in cell.paragraphs:
            for run in paragraph.runs:
                run.font.name = "Arial"
                run.font.size = Pt(10)
                run.font.bold = True
                run.font.color.rgb = None
    rows = [
        (
            "Run better today",
            "Notices, meetings, attendance, follow-up, support requests, member information and leadership records.",
        ),
        (
            "Make hidden value visible",
            "Members have skills, services, products, needs, gifts and capacity. GSN helps these become visible responsibly through tools like Spotlight, DemandBox, Shops and service records.",
        ),
        (
            "Help trust evidence travel",
            "When someone has participated, contributed, helped, served, traded responsibly or followed through, that value should not disappear when they move, change location or enter a new network.",
        ),
    ]
    for label, detail in rows:
        cells = table.add_row().cells
        cells[0].text = label
        cells[1].text = detail
        for cell in cells:
            set_cell_border(cell)
            for paragraph in cell.paragraphs:
                paragraph.paragraph_format.space_after = Pt(3)
                for run in paragraph.runs:
                    run.font.name = "Arial"
                    run.font.size = Pt(9.5)

    add_heading(doc, "Introduce TrustSlip Carefully", 1)
    add_script_line(
        doc,
        "People do not wake up every morning asking for TrustSlip. That is not how life works.",
    )
    add_script_line(
        doc,
        "People wake up needing help, customers, support, recognition, opportunity, accountability, safety, buyers, referrals, "
        "or proof that someone is serious.",
    )
    add_script_line(
        doc,
        "But in a community, the answer to someone's need may already be close by. The person sitting next to you may have "
        "the skill, service, product, wisdom, contact, or support you need. The problem is that the community often does "
        "not have a clear way to see these things, organise them, and preserve the evidence of what people have done.",
    )
    add_script_line(
        doc,
        "So GSN turns everyday community activity into visible trust evidence.",
    )
    add_script_line(
        doc,
        "TrustSlip records the moments where community activity becomes trust evidence.",
    )
    add_script_line(
        doc,
        "For example, when someone serves responsibly, responds to a need, delivers a service, contributes to the community, "
        "supports another member, repays, follows through, or is recognised by leaders, that moment should not disappear "
        "into memory or WhatsApp messages.",
    )

    add_heading(doc, "Explain The Tools Without Overloading Them", 1)
    add_body(
        doc,
        "Spotlight is not just advertising. In GSN, Spotlight helps show that a member is active, visible, and offering something useful to the community.",
    )
    add_body(
        doc,
        "DemandBox is not just asking for help. It helps make real needs visible so the community can respond, support, trade, or connect people properly.",
    )
    add_body(
        doc,
        "Shops are not just online shops. They help members show economic presence, continuity, products, services, and reliability inside the community.",
    )
    add_body(
        doc,
        "Together, these activities help the community form a clearer picture of who is participating, who is contributing, who is active, and where trust evidence is being created.",
    )

    add_heading(doc, "Bring It Back To The Church", 1)
    add_body(doc, "For a church, this could mean:")
    for item in [
        "leaders know who has received important notices",
        "members can respond to meetings or events",
        "follow-up does not depend only on memory",
        "support needs can be raised more clearly",
        "members' skills and services can become visible",
        "church activity can be recorded",
        "contribution and participation can be recognised",
        "leadership handover becomes easier",
        "useful evidence is not lost when people move",
    ]:
        add_bullet(doc, item)

    add_heading(doc, "Closing Discovery Question", 1)
    add_script_line(
        doc,
        "So my question to you is not simply, Do you like this app?",
    )
    add_script_line(
        doc,
        "My question is: if your church had a system that helped organise communication, attendance, follow-up, support, "
        "member visibility, and trust evidence, which part would be most useful first?",
    )
    add_script_line(
        doc,
        "And what would make you say: yes, this is worth testing in our church?",
    )

    add_heading(doc, "Important Cautions For Tomorrow", 1)
    add_body(
        doc,
        "Do not start with buying and selling. Some pastors may become cautious if the church conversation sounds like marketplace first. Start with church operations, support, communication, follow-up and member value.",
    )
    add_body(
        doc,
        "Do not say GSN judges behaviour. Say that GSN helps create visible evidence of participation, reliability and contribution.",
    )
    add_body(
        doc,
        "Use GSN, not GSM. Use Robert Gordon University, not Robert Golden University. Do not imply formal endorsement unless written confirmation exists.",
    )
    add_body(
        doc,
        "The strongest line to remember is: The church already creates trust and value every week. GSN helps the church see it, organise it, preserve it, and use it responsibly.",
    )

    doc.save(OUT_PATH)
    print(OUT_PATH)


if __name__ == "__main__":
    build_doc()
