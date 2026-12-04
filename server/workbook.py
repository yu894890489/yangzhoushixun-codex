import io
import re
from pathlib import Path
from zipfile import ZipFile

import xlrd
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

HEADERS = ('题型', '题干', '选项A', '选项B', '选项C', '选项D', '选项E', '选项F', '答案', '分值')
TYPES = {'单选': '单选', '单选题': '单选', '多选': '多选', '多选题': '多选', '判断': '判断', '判断题': '判断'}
LETTERS = 'ABCDEF'


def cell_text(value):
    if value is None or value == '':
        return ''
    return str(value).strip()


def parse_rows(rows):
    rows = iter(rows)
    header = [re.sub(r'\s+', '', cell_text(value)).upper() for value in next(rows, ())]
    aliases = {'题目': '题干', '正确答案': '答案', **{letter: '选项' + letter for letter in LETTERS}}
    header = [aliases.get(value, value) for value in header]
    if any(header.count(field) > 1 for field in HEADERS):
        raise ValueError('表头有重复列，请使用导入模板')
    columns = {field: header.index(field) for field in HEADERS if field in header}
    if not {'题型', '题干', '答案'} <= columns.keys():
        raise ValueError('首行必须包含题型、题干和答案列，请参考导入模板')

    questions = []
    for number, row in enumerate(rows, 2):
        if number > 10001:
            raise ValueError('首张工作表最多支持 10,000 行题目')
        if not any(cell_text(value) for value in row):
            continue
        values = {field: cell_text(row[i]) if i < len(row) else '' for field, i in columns.items()}
        kind = TYPES.get(values['题型'])
        prompt = values['题干']
        options = {letter: values['选项' + letter] for letter in LETTERS if values.get('选项' + letter)}
        answer = values['答案'].upper()
        if not kind or not prompt or len(prompt) > 3000 or any(len(v) > 1000 for v in options.values()):
            raise ValueError(f'第 {number} 行题型或题干无效，或题干、选项过长')
        if kind == '判断':
            options = options or {'A': '正确', 'B': '错误'}
            if set(options) != {'A', 'B'}:
                raise ValueError(f'第 {number} 行判断题需留空选项，或填写 A、B 两项')
            synonyms = {'对': '正确', '是': '正确', 'TRUE': '正确', '错': '错误', '否': '错误', 'FALSE': '错误'}
            answer = synonyms.get(answer, answer)
            if answer not in options:
                answer = next((key for key, value in options.items()
                               if synonyms.get(value.upper(), value.upper()) == answer), '')
        answers = sorted(set(re.sub(r'[\s,，、;；/+]+', '', answer)))
        if (len(options) < 2 or not set(answers) <= options.keys()
                or (kind == '多选' and len(answers) < 2)
                or (kind != '多选' and len(answers) != 1)):
            raise ValueError(f'第 {number} 行答案或选项无效，请检查题型和答案字母')
        points = values.get('分值') or '1'
        if not re.fullmatch(r'[0-9]{1,3}(?:\.0+)?', points) or not 1 <= int(points.split('.')[0]) <= 100:
            raise ValueError(f'第 {number} 行分值必须为 1–100 的整数')
        questions.append((kind, prompt, options, answers, int(points.split('.')[0])))
    if not questions:
        raise ValueError('首张工作表没有可导入的题目')
    return questions


def read_excel(file):
    suffix = Path(file.filename).suffix.lower()
    if suffix not in {'.xlsx', '.xls'}:
        raise ValueError('请选择 .xlsx 或 .xls 文件')
    try:
        if suffix == '.xls':
            book = xlrd.open_workbook(file_contents=file.read(), on_demand=True)
            try:
                sheet = book.sheet_by_index(0)
                if sheet.ncols > 128:
                    raise ValueError('首张工作表最多支持 128 列')
                return parse_rows(sheet.row_values(i) for i in range(sheet.nrows))
            finally:
                book.release_resources()
        with ZipFile(file.stream) as archive:
            if sum(entry.file_size for entry in archive.infolist()) > 50 * 1024 * 1024:
                raise ValueError('工作簿解压后超过 50 MB')
        file.stream.seek(0)
        book = load_workbook(file.stream, read_only=True, data_only=True, keep_links=False)
        try:
            sheet = book.worksheets[0]
            if sheet.max_column and sheet.max_column > 128:
                raise ValueError('首张工作表最多支持 128 列')
            return parse_rows(sheet.iter_rows(values_only=True, max_col=sheet.max_column or 128))
        finally:
            book.close()
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError('读取 Excel 失败，请检查文件是否损坏或加密') from exc


def template_file():
    book = Workbook()
    sheet = book.active
    sheet.title = '题库'
    sheet.append(HEADERS)
    sheet.append(['单选', 'CDU 开机前应核对什么？', '设备编号', '设备颜色', '', '', '', '', 'A', 1])
    sheet.append(['多选', 'CDU 开机前应检查哪些状态？', '控制箱供电', '阀门状态', '墙面颜色', '', '', '', 'AB', 2])
    sheet.append(['判断', '开机完成后应做好设备开机记录。', '', '', '', '', '', '', '正确', 1])
    sheet.freeze_panes = 'C2'
    for cell in sheet[1]:
        cell.font = Font(bold=True, color='FFFFFF')
        cell.fill = PatternFill('solid', fgColor='155E63')
    for column, width in enumerate((14, 48, 19, 19, 19, 19, 19, 19, 14, 12), 1):
        sheet.column_dimensions[get_column_letter(column)].width = width
    for row in sheet.iter_rows():
        for cell in row:
            cell.alignment = Alignment(vertical='center', wrap_text=True)
    instructions = book.create_sheet('填写说明')
    instructions.append(['保留首行表头，将示例题替换为正式题目。系统只读取首张工作表。'])
    instructions.append(['单选填 A–F 中一个字母，多选填两个或以上字母（例如 AB），判断可填正确或错误。'])
    instructions.append(['判断题可留空选项，默认 A 为正确、B 为错误。分值可留空，默认每题 1 分。'])
    instructions.column_dimensions['A'].width = 90
    result = io.BytesIO()
    book.save(result)
    result.seek(0)
    return result
