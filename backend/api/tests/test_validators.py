from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase

from api.validators import (
    MAX_FILE_SIZE,
    validate_file_extension,
    validate_file_size,
    validate_image_file,
    validate_specimen_type,
)


class _FakeFile:
    def __init__(self, name, size=0):
        self.name = name
        self.size = size


class SpecimenTypeValidatorTests(SimpleTestCase):

    def test_cube_accepts_only_cube_15(self):
        validate_specimen_type('cube', 'cube_15')
        with self.assertRaises(ValidationError):
            validate_specimen_type('cube', 'cyl_300_150')

    def test_cylinder_accepts_known_sizes(self):
        validate_specimen_type('cylinder', 'cyl_300_150')
        validate_specimen_type('cylinder', 'cyl_200_100')
        with self.assertRaises(ValidationError):
            validate_specimen_type('cylinder', 'cube_15')

    def test_unknown_specimen_type_is_not_validated(self):
        validate_specimen_type('beam', 'anything')


class FileValidatorTests(SimpleTestCase):

    def test_image_extension_is_case_insensitive(self):
        validate_image_file(_FakeFile('photo.JPG'))
        validate_image_file(SimpleUploadedFile('photo.png', b'x'))

    def test_image_rejects_non_image(self):
        with self.assertRaises(ValidationError):
            validate_image_file(_FakeFile('report.pdf'))

    def test_file_extension_allows_documents_and_images(self):
        for name in ('report.pdf', 'sheet.xlsx', 'clip.mp4', 'photo.gif'):
            validate_file_extension(_FakeFile(name))

    def test_file_extension_rejects_executables(self):
        with self.assertRaises(ValidationError):
            validate_file_extension(_FakeFile('malware.exe'))

    def test_file_without_extension_is_rejected(self):
        with self.assertRaises(ValidationError):
            validate_file_extension(_FakeFile('README'))

    def test_file_size_boundary(self):
        validate_file_size(_FakeFile('a.pdf', size=MAX_FILE_SIZE))
        with self.assertRaises(ValidationError):
            validate_file_size(_FakeFile('a.pdf', size=MAX_FILE_SIZE + 1))
