from pathlib import Path
import re
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics
from reportlab.lib.enums import TA_LEFT

root=Path.cwd(); out=root/'docs'/'gsn-user-guide'
md_path=out/'GSN_SELF_SERVICE_USER_GUIDE.md'
docx_path=out/'GSN_SELF_SERVICE_USER_GUIDE.docx'
pdf_path=out/'GSN_SELF_SERVICE_USER_GUIDE.pdf'
text=md_path.read_text(encoding='utf-8')

# compact_reference_guide preset tokens used:
# Letter portrait; margins 1in; Calibri 11; body after 6pt line spacing 1.25;
# h1 16 blue before 18 after 10; h2 13 blue before 14 after 7; h3 12 dark blue before 10 after 5.

def set_spacing(style, before=0, after=6, line=1.25):
    pf=style.paragraph_format; pf.space_before=Pt(before); pf.space_after=Pt(after); pf.line_spacing=line

def set_run_font(style, size, color=None, bold=False):
    font=style.font; font.name='Calibri'; font.size=Pt(size); font.bold=bold
    if color: font.color.rgb=RGBColor.from_string(color.replace('#',''))

doc=Document()
sec=doc.sections[0]
sec.page_width=Inches(8.5); sec.page_height=Inches(11)
for s in doc.sections:
    s.top_margin=s.right_margin=s.bottom_margin=s.left_margin=Inches(1)
    s.header_distance=Inches(0.492); s.footer_distance=Inches(0.492)
styles=doc.styles
set_run_font(styles['Normal'],11,'000000'); set_spacing(styles['Normal'],0,6,1.25)
for name,size,color,before,after in [('Heading 1',16,'2E74B5',18,10),('Heading 2',13,'2E74B5',14,7),('Heading 3',12,'1F4D78',10,5)]:
    set_run_font(styles[name],size,color,True); set_spacing(styles[name],before,after,1.25)
# footer
p=sec.footer.paragraphs[0]; p.alignment=WD_ALIGN_PARAGRAPH.RIGHT; r=p.add_run('GSN self-service guide - Page '); r.font.size=Pt(9); r.font.color.rgb=RGBColor(85,85,85)
fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),'PAGE'); p._p.append(fld)

def add_para(line):
    p=doc.add_paragraph(style='Normal')
    # inline code as plain monospace-like emphasis is kept simple for compatibility
    for i,part in enumerate(re.split(r'(`[^`]+`)', line)):
        if not part: continue
        run=p.add_run(part.strip('`') if part.startswith('`') and part.endswith('`') else part)
        if part.startswith('`') and part.endswith('`'):
            run.font.name='Courier New'; run.font.size=Pt(10)
    return p

lines=text.splitlines(); i=0
while i < len(lines):
    line=lines[i]
    if not line.strip(): i+=1; continue
    if line.startswith('# '):
        p=doc.add_paragraph(); p.paragraph_format.space_after=Pt(3)
        r=p.add_run(line[2:]); r.font.name='Calibri'; r.font.size=Pt(26); r.font.bold=False; r.font.color.rgb=RGBColor(0,0,0)
    elif line.startswith('## '): doc.add_paragraph(line[3:], style='Heading 1')
    elif line.startswith('### '): doc.add_paragraph(line[4:], style='Heading 2')
    elif line.startswith('|'):
        block=[]
        while i < len(lines) and lines[i].startswith('|'):
            if not set(lines[i].replace('|','').replace('-','').replace(':','').strip()) == set(): block.append(lines[i])
            i+=1
        rows=[]
        for row in block:
            cells=[c.strip() for c in row.strip('|').split('|')]
            if not all(re.fullmatch(r'-+', c.replace(' ','').replace(':','')) for c in cells): rows.append(cells)
        if rows:
            table=doc.add_table(rows=len(rows), cols=max(len(r) for r in rows))
            table.style='Table Grid'; table.autofit=False
            for ri,row in enumerate(rows):
                for ci,cell in enumerate(row):
                    table.cell(ri,ci).text=cell
                    for p in table.cell(ri,ci).paragraphs:
                        for run in p.runs: run.font.name='Calibri'; run.font.size=Pt(9 if len(rows[0])>3 else 10)
                        p.paragraph_format.space_after=Pt(0)
        continue
    elif line.startswith('- '):
        p=doc.add_paragraph(line[2:], style='List Bullet'); p.paragraph_format.space_after=Pt(4); p.paragraph_format.line_spacing=1.25
    elif re.match(r'\d+\. ', line):
        p=doc.add_paragraph(re.sub(r'^\d+\. ', '', line), style='List Number'); p.paragraph_format.space_after=Pt(4); p.paragraph_format.line_spacing=1.25
    else: add_para(line)
    i+=1

doc.save(docx_path)

# PDF from same Markdown content, simple public guide rendering.
styles=getSampleStyleSheet()
body=ParagraphStyle('Body', parent=styles['BodyText'], fontName='Helvetica', fontSize=9.5, leading=12.5, spaceAfter=6, alignment=TA_LEFT)
h1=ParagraphStyle('H1', parent=styles['Heading1'], fontName='Helvetica-Bold', fontSize=15, leading=18, textColor=colors.HexColor('#2E74B5'), spaceBefore=14, spaceAfter=8)
h2=ParagraphStyle('H2', parent=styles['Heading2'], fontName='Helvetica-Bold', fontSize=12, leading=15, textColor=colors.HexColor('#2E74B5'), spaceBefore=10, spaceAfter=6)
title_style=ParagraphStyle('Title', parent=styles['Title'], fontName='Helvetica', fontSize=22, leading=26, textColor=colors.black, spaceAfter=10)

def esc(s): return s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;')
story=[]; lines=text.splitlines(); i=0
while i < len(lines):
    line=lines[i]
    if not line.strip(): i+=1; continue
    if line.startswith('# '): story.append(Paragraph(esc(line[2:]), title_style)); story.append(Spacer(1,0.05*inch))
    elif line.startswith('## '): story.append(Paragraph(esc(line[3:]), h1))
    elif line.startswith('### '): story.append(Paragraph(esc(line[4:]), h2))
    elif line.startswith('|'):
        block=[]
        while i < len(lines) and lines[i].startswith('|'):
            row=lines[i]
            if not re.match(r'^\|[\s\-:\|]+$', row): block.append([esc(c.strip()) for c in row.strip('|').split('|')])
            i+=1
        if block:
            table=Table(block, repeatRows=1, hAlign='LEFT')
            table.setStyle(TableStyle([('GRID',(0,0),(-1,-1),0.25,colors.HexColor('#DADCE0')),('BACKGROUND',(0,0),(-1,0),colors.HexColor('#E8EEF5')),('FONT',(0,0),(-1,-1),'Helvetica',7.5),('FONT',(0,0),(-1,0),'Helvetica-Bold',7.5),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),4),('RIGHTPADDING',(0,0),(-1,-1),4),('TOPPADDING',(0,0),(-1,-1),4),('BOTTOMPADDING',(0,0),(-1,-1),4)]))
            story.append(table); story.append(Spacer(1,0.08*inch))
        continue
    elif line.startswith('- '): story.append(Paragraph('• '+esc(line[2:]), body))
    elif re.match(r'\d+\. ', line): story.append(Paragraph(esc(line), body))
    else: story.append(Paragraph(esc(line), body))
    i+=1

def footer(canvas, doc):
    canvas.saveState(); canvas.setFont('Helvetica',8); canvas.setFillColor(colors.HexColor('#555555'))
    canvas.drawRightString(letter[0]-inch,0.5*inch,f'GSN self-service guide - Page {doc.page}')
    canvas.restoreState()
SimpleDocTemplate(str(pdf_path), pagesize=letter, rightMargin=inch, leftMargin=inch, topMargin=inch, bottomMargin=inch).build(story,onFirstPage=footer,onLaterPages=footer)
print(docx_path)
print(pdf_path)
