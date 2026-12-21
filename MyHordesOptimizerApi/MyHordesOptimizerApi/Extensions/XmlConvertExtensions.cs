using System.IO;
using System.Xml;
using System.Xml.Serialization;

namespace MyHordesOptimizerApi.Extensions
{
    public static class XmlConvertExtensions
    {
        public static T FromXml<T>(this string xmlString)
        {
            XmlSerializer xmls = new XmlSerializer(typeof(T));
            // Pas de DTD ni de résolution externe (CA5369).
            var settings = new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null };
            using TextReader textReader = new StringReader(xmlString);
            using var xmlReader = XmlReader.Create(textReader, settings);
            return (T)xmls.Deserialize(xmlReader)!;
        }
    }
}
